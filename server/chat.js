import { randomUUID } from 'node:crypto'
import { MAX_TOPICS, topics } from '../shared/chat.js'

const allowedTopics = new Set(topics.map(({ id }) => id))
const publicKeyPattern = /^[A-Za-z0-9+/]{43}=$/
const noncePattern = /^[A-Za-z0-9+/]{32}$/
const cipherPattern = /^[A-Za-z0-9+/]+={0,2}$/
const replyWith = (reply, body) => { if (typeof reply === 'function') reply(body) }

export function setupChat(io, verify) {
  const clients = new Map()
  const waiting = new Set()

  function end(client, block = false) {
    client.attempt++
    waiting.delete(client)
    const match = client.match
    if (!match) return
    client.match = null
    const peer = match.peer
    peer.match = null
    if (block) {
      client.blocked.add(peer.socket.id)
      peer.blocked.add(client.socket.id)
    }
    peer.socket.emit('chat:ended', { id: match.id })
  }

  function pair(client, peer, shared) {
    const id = randomUUID()
    waiting.delete(peer)
    client.match = { id, peer }
    peer.match = { id, peer: client }
    client.socket.emit('chat:match', { id, shared, publicKey: peer.publicKey })
    peer.socket.emit('chat:match', { id, shared, publicKey: client.publicKey })
  }

  io.on('connection', (socket) => {
    if (clients.size >= 2000) {
      socket.emit('chat:unavailable')
      socket.disconnect(true)
      return
    }
    const client = {
      socket, topics: [], publicKey: '', match: null, checking: false, attempt: 0,
      blocked: new Set(), lastJoin: 0, sent: [], lastTyping: 0,
    }
    clients.set(socket.id, client)
    io.emit('chat:presence', clients.size)

    socket.on('chat:join', async (data, reply) => {
      const now = Date.now()
      if (client.checking || client.match || waiting.has(client) || now - client.lastJoin < 750) {
        return replyWith(reply, { ok: false, error: 'busy' })
      }
      client.lastJoin = now
      if (typeof data?.publicKey !== 'string' || !publicKeyPattern.test(data.publicKey)) {
        return replyWith(reply, { ok: false, error: 'key' })
      }
      const attempt = ++client.attempt
      client.checking = true
      try {
        const token = data?.token
        const valid = typeof token === 'string' && token.length <= 4096 && await verify(token)
        if (attempt !== client.attempt || !socket.connected) {
          return replyWith(reply, { ok: false, error: 'cancelled' })
        }
        if (!valid) return replyWith(reply, { ok: false, error: 'verification' })
      } catch {
        return replyWith(reply, { ok: false, error: 'unavailable' })
      } finally {
        client.checking = false
      }

      client.publicKey = data.publicKey
      client.topics = Array.isArray(data?.topics)
        ? [...new Set(data.topics.filter((id) => allowedTopics.has(id)))].slice(0, MAX_TOPICS)
        : []
      let fallback
      let preferred
      let overlap = []
      for (const peer of waiting) {
        if (client.blocked.has(peer.socket.id)) continue
        fallback ??= peer
        const shared = client.topics.filter((id) => peer.topics.includes(id))
        if (shared.length > overlap.length) {
          overlap = shared
          preferred = peer
        }
      }
      const peer = preferred ?? fallback
      if (peer) pair(client, peer, overlap)
      else waiting.add(client)
      replyWith(reply, { ok: true })
    })

    socket.on('chat:message', (data, reply) => {
      const match = client.match
      if (!match || data?.id !== match.id) return replyWith(reply, { ok: false, error: 'ended' })
      const { nonce, ciphertext } = data
      if (typeof nonce !== 'string' || !noncePattern.test(nonce) ||
          typeof ciphertext !== 'string' || ciphertext.length < 24 || ciphertext.length > 6144 ||
          ciphertext.length % 4 !== 0 || !cipherPattern.test(ciphertext)) {
        return replyWith(reply, { ok: false, error: 'length' })
      }
      const now = Date.now()
      client.sent = client.sent.filter((time) => now - time < 10_000)
      if (client.sent.length >= 8) return replyWith(reply, { ok: false, error: 'slow' })
      client.sent.push(now)
      const message = { id: randomUUID(), matchId: match.id, nonce, ciphertext }
      match.peer.socket.emit('chat:message', message)
      replyWith(reply, { ok: true, message })
    })

    socket.on('chat:typing', (id) => {
      const now = Date.now()
      if (!client.match || id !== client.match.id || now - client.lastTyping < 800) return
      client.lastTyping = now
      client.match.peer.socket.emit('chat:typing', id)
    })

    socket.on('chat:leave', (data) => {
      end(client, data?.block === true && Boolean(client.match) && data.id === client.match.id)
    })

    socket.on('disconnect', () => {
      end(client)
      clients.delete(socket.id)
      for (const other of clients.values()) other.blocked.delete(socket.id)
      io.emit('chat:presence', clients.size)
    })
  })
}
