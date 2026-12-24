import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { Server } from 'socket.io'
import { io as connect } from 'socket.io-client'
import { setupChat } from '../server/chat.js'
import { createChatKeys, preparePeer, encryptMessage, decryptMessage } from '../src/secureChat.js'

async function fixture(t, verify) {
  const server = createServer()
  const io = new Server(server)
  const clients = []
  const keys = new WeakMap()
  setupChat(io, verify)
  t.after(async () => {
    for (const client of clients) client.disconnect()
    await io.close()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return async () => {
    const client = connect(`http://127.0.0.1:${server.address().port}`, {
      transports: ['websocket'], reconnection: false, autoConnect: false,
    })
    clients.push(client)
    keys.set(client, await createChatKeys())
    client.keys = keys.get(client)
    const ready = once(client, 'connect')
    client.connect()
    await ready
    return client
  }
}
const join = (client, topics = [], token = `proof-${randomUUID()}`) =>
  client.timeout(1000).emitWithAck('chat:join', { topics, token, publicKey: client.keys.publicKey })

test('requires verification, prefers a shared interest, and relays only to the active partner', { timeout: 5000 }, async (t) => {
  const used = new Set()
  const client = await fixture(t, (token) => {
    if (!token.startsWith('proof-') || used.has(token)) return false
    used.add(token)
    return true
  })
  const [older, preferred, visitor] = await Promise.all([client(), client(), client()])
  let idleWasContacted = false
  older.on('chat:match', () => { idleWasContacted = true })
  older.on('chat:message', () => { idleWasContacted = true })
  assert.deepEqual(await join(older, ['life'], 'proof-first'), { ok: true })

  // Put both candidates in the queue by having the older participant cancel and
  // rejoin after the preferred client has blocked it.
  const olderMatched = once(older, 'chat:match')
  assert.deepEqual(await join(preferred, ['music']), { ok: true })
  const [prior] = await olderMatched
  const olderEnded = once(older, 'chat:ended')
  preferred.emit('chat:leave', { id: prior.id, block: true })
  await olderEnded
  idleWasContacted = false

  assert.deepEqual(await join(visitor, [], 'invalid'), { ok: false, error: 'verification' })
  await new Promise((resolve) => setTimeout(resolve, 800))
  assert.deepEqual(await join(older, ['life'], 'proof-first'), { ok: false, error: 'verification' })
  await new Promise((resolve) => setTimeout(resolve, 800))
  assert.deepEqual(await join(older, ['life']), { ok: true })
  assert.deepEqual(await join(preferred, ['music']), { ok: true })
  const receivedMatch = once(preferred, 'chat:match')
  const visitorMatch = once(visitor, 'chat:match')
  assert.deepEqual(await join(visitor, ['music']), { ok: true })
  const [match] = await receivedMatch
  const [otherMatch] = await visitorMatch
  assert.deepEqual(match.shared, ['music'])
  const visitorPeer = preparePeer(visitor.keys, otherMatch.publicKey)
  const preferredPeer = preparePeer(preferred.keys, match.publicKey)
  assert.equal(visitorPeer.code, preferredPeer.code)

  assert.deepEqual(await visitor.timeout(1000).emitWithAck('chat:message', { id: prior.id, text: 'stale' }), { ok: false, error: 'ended' })
  assert.deepEqual(await visitor.timeout(1000).emitWithAck('chat:message', { id: match.id, text: 'plaintext' }), { ok: false, error: 'length' })
  const envelope = encryptMessage(visitor.keys, visitorPeer, match.id, 'hello')
  const receivedMessage = once(preferred, 'chat:message')
  const result = await visitor.timeout(1000).emitWithAck('chat:message', { id: match.id, ...envelope })
  assert.equal(result.ok, true)
  assert.deepEqual((await receivedMessage)[0], result.message)
  assert.equal(result.message.text, undefined)
  assert.equal(decryptMessage(preferred.keys, preferredPeer, match.id, result.message), 'hello')
  assert.throws(() => decryptMessage(preferred.keys, preferredPeer, 'another-room', result.message))
  const altered = { ...result.message, ciphertext: 'A' + result.message.ciphertext.slice(1) }
  if (altered.ciphertext === result.message.ciphertext) altered.ciphertext = 'B' + result.message.ciphertext.slice(1)
  assert.throws(() => decryptMessage(preferred.keys, preferredPeer, match.id, altered))
  const waitingBarrier = once(older, 'chat:presence')
  visitor.disconnect()
  await waitingBarrier
  assert.equal(idleWasContacted, false)
})

test('cancelling a pending verification keeps the visitor out of the queue', { timeout: 5000 }, async (t) => {
  let started
  let finish
  const verificationStarted = new Promise((resolve) => { started = resolve })
  const incomingProof = new Promise((resolve) => { finish = resolve })
  const client = await fixture(t, (token) => {
    if (token !== 'slow') return true
    started()
    return incomingProof
  })
  const slow = await client()
  const joining = join(slow, ['movies'], 'slow')
  await verificationStarted
  slow.emit('chat:leave')
  // WebSocket packets on this connection are processed in order.
  assert.deepEqual(await join(slow), { ok: false, error: 'busy' })
  finish(true)
  assert.deepEqual(await joining, { ok: false, error: 'cancelled' })
})
