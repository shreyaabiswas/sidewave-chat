import assert from 'node:assert/strict'
import { test } from 'node:test'
import { io as connect } from 'socket.io-client'
import { createChatKeys } from '../src/secureChat.js'
import { createOffbeat } from '../server/index.js'

test('serves the SPA routes, a real 404, and gates entry to the live queue', { timeout: 6000 }, async (t) => {
  const { server, io } = await createOffbeat()
  t.after(() => io.close())
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${server.address().port}`
  assert.deepEqual(await (await fetch(url + '/health')).json(), { ok: true })
  for (const path of ['/', '/terms', '/privacy', '/error', '/lost']) {
    const response = await fetch(url + path, { headers: { Accept: 'text/html' } })
    assert.equal(response.status, path === '/lost' ? 404 : 200)
    const html = await response.text()
    assert.match(html, /<div id="app"><\/div>/)
    if (path === '/privacy') assert.match(html, /<title>Privacy — Sidewave<\/title>/)
    if (path === '/lost') assert.match(html, /name="robots" content="noindex, follow"/)
  }
  assert.equal((await fetch(url + '/api/stats')).status, 404)
  const challenge = await fetch(url + '/api/challenge')
  assert.equal(challenge.status, 200)
  assert.equal(challenge.headers.get('cache-control'), 'no-store')
  assert.equal((await fetch(url + '/api/challenge', { headers: { Origin: 'https://example.invalid' } })).status, 403)

  const socket = connect(url, { transports: ['websocket'], reconnection: false, autoConnect: false })
  t.after(() => socket.disconnect())
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve).once('connect_error', reject).connect()
  })
  const result = await socket.timeout(1000).emitWithAck('chat:join', { token: 'invalid', publicKey: (await createChatKeys()).publicKey })
  assert.deepEqual(result, { ok: false, error: 'verification' })
})

test('configured public origin provides canonical URLs and an XML sitemap', { timeout: 6000 }, async (t) => {
  const previous = process.env.PUBLIC_ORIGIN
  process.env.PUBLIC_ORIGIN = 'https://chat.example'
  t.after(() => {
    if (previous === undefined) delete process.env.PUBLIC_ORIGIN
    else process.env.PUBLIC_ORIGIN = previous
  })
  const { server, io } = await createOffbeat()
  t.after(() => io.close())
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${server.address().port}`
  const html = await (await fetch(url + '/privacy')).text()
  assert.match(html, /rel="canonical" href="https:\/\/chat.example\/privacy"/)
  assert.match(html, /property="og:url" content="https:\/\/chat.example\/privacy"/)
  const sitemap = await (await fetch(url + '/sitemap.xml')).text()
  assert.match(sitemap, /<loc>https:\/\/chat.example\/privacy<\/loc>/)
  assert.doesNotMatch(sitemap, /\/error/)
})
