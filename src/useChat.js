import { io } from 'socket.io-client'
import { createChatKeys, preparePeer, encryptMessage, decryptMessage, clearKeys } from './secureChat.js'
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'

export function useChat(widget, selected) {
  const state = ref('idle')
  const status = ref('')
  const presence = ref(null)
  const match = shallowRef(null)
  const messages = ref([])
  const draft = ref('')
  const typing = ref(false)
  const sending = ref(false)
  const socket = io({ autoConnect: false, timeout: 5000 })
  let attempt = 0
  let typingTimer
  let keys = null
  let peer = null
  const seenNonces = new Set()

  function clearChat() {
    clearKeys(keys)
    keys = null
    peer = null
    seenNonces.clear()
    match.value = null
    messages.value = []
    draft.value = ''
    sending.value = false
    typing.value = false
    clearTimeout(typingTimer)
  }

  function leave(block = false) {
    attempt++
    widget.value?.cancel()
    if (socket.connected) socket.emit('chat:leave', { id: match.value?.id, block })
    clearChat()
    state.value = 'idle'
    status.value = block ? 'Chat ended. That connection is blocked.' : ''
  }

  socket.on('chat:presence', (count) => { presence.value = count })
  socket.on('chat:unavailable', () => { status.value = 'The lobby is full. Please try again later.' })
  socket.on('disconnect', () => {
    const active = state.value !== 'idle'
    leave()
    presence.value = null
    if (active) status.value = 'The connection dropped. You can try again.'
  })

  socket.on('chat:match', (room) => {
    if (!['joining', 'waiting'].includes(state.value)) return
    try {
      peer = preparePeer(keys, room.publicKey)
    } catch {
      leave()
      status.value = 'Couldn’t establish an encrypted chat. Please try again.'
      return
    }
    messages.value = []
    match.value = { id: room.id, shared: room.shared, code: peer.code }
    state.value = 'chat'
    status.value = ''
  })
  socket.on('chat:ended', ({ id }) => {
    if (match.value?.id !== id) return
    clearChat()
    state.value = 'idle'
    status.value = 'Your chat partner left. Start a new chat whenever you’re ready.'
  })
  socket.on('chat:typing', (id) => {
    if (match.value?.id !== id) return
    typing.value = true
    clearTimeout(typingTimer)
    typingTimer = setTimeout(() => { typing.value = false }, 2200)
  })

  function append(message, own) {
    messages.value.push({ ...message, own })
    if (messages.value.length > 100) messages.value.shift()
  }

  socket.on('chat:message', (message) => {
    if (match.value?.id !== message.matchId) return
    try {
      if (seenNonces.has(message.nonce) || seenNonces.size >= 10000) throw new Error('Duplicate message')
      const text = decryptMessage(keys, peer, match.value.id, message)
      seenNonces.add(message.nonce)
      typing.value = false
      append({ id: message.id, text }, false)
    } catch {
      status.value = 'A message could not be verified and was not displayed.'
    }
  })

  function ensureConnected() {
    if (socket.connected) return Promise.resolve()
    return new Promise((resolve, reject) => {
      function finish(error) {
        clearTimeout(timer)
        socket.off('connect', ready)
        socket.off('connect_error', finish)
        if (error) reject(error)
        else resolve()
      }
      const ready = () => finish()
      const timer = setTimeout(() => finish(new Error('Connection timeout')), 5500)
      socket.once('connect', ready)
      socket.once('connect_error', finish)
      socket.connect()
    })
  }

  async function join() {
    if (state.value !== 'idle') return
    const token = widget.value?.getResponse()
    if (!token) {
      status.value = 'Please complete the check before finding a stranger.'
      return
    }
    const current = ++attempt
    state.value = 'joining'
    status.value = ''
    try {
      await ensureConnected()
      if (attempt !== current) return
      const newKeys = await createChatKeys()
      if (attempt !== current) { clearKeys(newKeys); return }
      keys = newKeys
      const result = await socket.timeout(6000).emitWithAck('chat:join', {
        topics: selected.value, token, publicKey: keys.publicKey,
      })
      if (attempt !== current) return
      widget.value?.reset()
      if (result.ok) {
        if (state.value === 'joining') state.value = 'waiting'
      } else {
        clearChat()
        state.value = 'idle'
        status.value = result.error === 'busy' ? 'Give it a second and try again.' : 'Couldn’t enter the lobby. Complete the check and try again.'
      }
    } catch {
      if (attempt !== current) return
      leave()
      status.value = 'Couldn’t connect to the lobby. Please try again.'
    }
  }

  async function send() {
    const text = draft.value.trim()
    const id = match.value?.id
    if (!text || !id || sending.value || !socket.connected) return
    sending.value = true
    status.value = ''
    const before = draft.value
    try {
      const envelope = encryptMessage(keys, peer, id, text)
      const result = await socket.timeout(5000).emitWithAck('chat:message', { id, ...envelope })
      if (match.value?.id !== id) return
      if (result.ok) {
        append({ id: result.message.id, text }, true)
        if (draft.value === before) draft.value = ''
      } else {
        status.value = result.error === 'slow' ? 'Slow down a little before sending another message.' : 'Couldn’t send that message.'
      }
    } catch {
      if (match.value?.id === id) status.value = 'The message wasn’t confirmed.'
    } finally {
      if (match.value?.id === id) sending.value = false
    }
  }

  function sendTyping() {
    if (match.value && draft.value) socket.volatile.emit('chat:typing', match.value.id)
  }

  onMounted(() => socket.connect())
  onBeforeUnmount(() => {
    attempt++
    clearChat()
    socket.removeAllListeners()
    socket.disconnect()
  })

  return { state, status, presence, match, messages, draft, typing, sending, join, leave, send, sendTyping }
}
