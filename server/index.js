import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { pageMeta } from '../shared/seo.js'
import { isIP } from 'node:net'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { Server } from 'socket.io'
import { createProtection, securityProfiles } from 'rootcap'
import { createApiHandler } from 'rootcap/server'
import { setupChat } from './chat.js'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const scope = 'offbeat-chat'
const pages = new Set(['/', '/terms', '/privacy', '/error'])
const MAX_ENTRIES = 20_000
const escapeMarkup = (value) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

export async function createOffbeat({ dev = false } = {}) {
  const app = express()
  const server = createServer(app)
  const dist = resolve(root, 'dist')
  const entry = resolve(dist, 'index.html')
  const secret = process.env.ROOTCAP_SECRET ?? randomBytes(48).toString('hex')
  const onRailway = Boolean(process.env.RAILWAY_ENVIRONMENT_ID)
  const hops = Number(process.env.TRUST_PROXY_HOPS ?? 0)
  const origin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : null
  if (origin && !/^https?:\/\//.test(origin)) throw new Error('PUBLIC_ORIGIN must be an HTTP(S) origin')
  if (secret.length < 32) throw new Error('ROOTCAP_SECRET must have at least 32 characters')
  if (!Number.isInteger(hops) || hops < 0) throw new Error('TRUST_PROXY_HOPS must be a non-negative integer')

  app.disable('x-powered-by')
  app.set('trust proxy', hops)

  const limits = new Map()
  const consumed = new Map()
  const cleanup = setInterval(() => {
    const now = Date.now()
    for (const [key, value] of limits) if (value.until <= now) limits.delete(key)
    for (const [key, expiry] of consumed) if (expiry <= now) consumed.delete(key)
  }, 30_000).unref()
  server.once('close', () => clearInterval(cleanup))

  const protection = createProtection({
    keys: [secret],
    consumeChallenges: true,
    consumeTokens: true,
    store: {
      async consume(kind, id, expires) {
        const key = `${kind}:${id}`
        if ((consumed.get(key) ?? 0) > Date.now() || consumed.size >= MAX_ENTRIES) return false
        consumed.set(key, expires)
        return true
      },
    },
  })

  function sameOrigin(req) {
    const source = req.headers.origin
    if (!source) return true
    try {
      const parsed = new URL(source)
      const host = onRailway ? req.headers['x-forwarded-host'] || req.headers.host : req.headers.host
      return origin ? parsed.origin === origin : parsed.host === host && (!onRailway || parsed.protocol === 'https:')
    } catch { return false }
  }

  function allowProof(req) {
    const edgeIp = onRailway ? req.headers['x-real-ip'] : undefined
    const key = typeof edgeIp === 'string' && isIP(edgeIp) ? edgeIp : req.ip
    const now = Date.now()
    const bucket = limits.get(key)
    if (bucket?.until > now) return ++bucket.count <= 40
    if (limits.size >= MAX_ENTRIES && !limits.has(key)) return false
    limits.set(key, { until: now + 60_000, count: 1 })
    return true
  }

  const proof = createApiHandler({
    secret, protection, scope, challenge: securityProfiles.light, tokenTtlMs: 120_000,
    rateLimit: allowProof,
  })

  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Referrer-Policy', 'no-referrer')
    res.set('X-Frame-Options', 'SAMEORIGIN')
    next()
  })

  app.get('/health', (_req, res) => {
    const ready = dev || existsSync(entry)
    res.status(ready ? 200 : 503).json({ ok: ready })
  })
  app.use(async (req, res, next) => {
    if (!['/api/challenge', '/api/verify'].includes(req.path)) return next()
    res.set('Cache-Control', 'no-store')
    if (!sameOrigin(req)) return res.sendStatus(403)
    if (!(await proof(req, res))) next()
  })
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }))
  app.get('/sitemap.xml', (_req, res) => {
    if (!origin) return res.sendStatus(404)
    const urls = ['/', '/terms', '/privacy'].map((path) => `<url><loc>${escapeMarkup(origin + path)}</loc></url>`).join('')
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`)
  })

  const io = new Server(server, {
    serveClient: false,
    maxHttpBufferSize: 8192,
    allowRequest: (req, done) => done(null, sameOrigin(req)),
  })
  setupChat(io, (token) => protection.verifyToken(token, { scope }))

  let vite
  if (dev) {
    const { createServer: createVite } = await import('vite')
    vite = await createVite({ root, appType: 'spa', server: { middlewareMode: { server } } })
    app.use(vite.middlewares)
    server.once('close', () => { void vite.close() })
  } else {
    app.use('/assets', express.static(resolve(dist, 'assets'), { immutable: true, maxAge: '1y' }))
    app.use(express.static(dist, { index: false }))
    app.get('/{*path}', async (req, res, next) => {
      if (!req.accepts('html') || /^\/assets(?:\/|$)/.test(req.path)) return res.sendStatus(404)
      try {
        const path = req.path.toLowerCase().replace(/\/$/, '') || '/'
        const meta = pageMeta[path] ?? pageMeta.notFound
        const html = await readFile(entry, 'utf8')
        let response = html
          .replace(/<title>.*?<\/title>/, `<title>${escapeMarkup(meta.title)}</title>`)
          .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*(")/g, (_, before, after) => before + escapeMarkup(meta.description) + after)
          .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*(")/g, (_, before, after) => before + escapeMarkup(meta.title) + after)
          .replace('name="robots" content="index, follow"', `name="robots" content="${meta.noindex ? 'noindex, follow' : 'index, follow'}"`)
        if (origin && !meta.noindex) {
          const url = escapeMarkup(origin + path)
          response = response.replace('</head>', `<link rel="canonical" href="${url}"><meta property="og:url" content="${url}"></head>`)
        }
        res.status(pages.has(path) ? 200 : 404).set('Cache-Control', 'no-cache').type('html').send(response)
      } catch (error) { next(error) }
    })
  }

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error)
    res.status(error.status === 404 ? 404 : 500).json({ error: 'request_failed' })
  })
  return { server, io, app }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dev = process.argv.includes('--dev')
  const { server, io } = await createOffbeat({ dev })
  const port = Number(process.env.PORT ?? 3000)
  server.listen(port, '0.0.0.0', () => console.log(`Sidewave listening on port ${port}`))
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void io.close() })
}
