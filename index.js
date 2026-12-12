import crypto from 'crypto'
import path from 'path'
import { fileURLToPath } from 'url'
import express from 'express'
import config from './config.js'
import { requestPairing, shutdown, startBot, state } from './bot.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
app.set('trust proxy', 1) // behind Render's proxy → real client IP
app.disable('x-powered-by')
app.use(express.json({ limit: '5kb' }))
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' })
  next()
})

// --- tiny rate limiter for the pairing endpoint: 5 tries / 10 min / IP ---
const hits = new Map()
function limited(ip) {
  const now = Date.now()
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000)
  list.push(now)
  hits.set(ip, list)
  if (hits.size > 5000) hits.clear()
  return list.length > 5
}

const sameText = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest()
  const hb = crypto.createHash('sha256').update(String(b)).digest()
  return crypto.timingSafeEqual(ha, hb)
}

const mask = (id) => {
  const n = (id || '').split(/[:@]/)[0]
  return n.length > 6 ? `${n.slice(0, 3)}${'•'.repeat(n.length - 6)}${n.slice(-3)}` : n
}

app.get('/health', (_req, res) => res.type('text').send('ok'))

app.get('/api/status', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({
    botName: config.BOT_NAME,
    status: state.status,
    user: state.user ? mask(state.user.id) : null,
    lastError: state.lastError,
    uptime: Math.floor(process.uptime()),
    passwordRequired: !!config.PAIR_PASSWORD
  })
})

app.post('/api/pair', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  if (limited(req.ip)) return res.status(429).json({ error: 'Romba try pannitteenga. 10 nimidam kazhichu try pannunga.' })
  if (config.PAIR_PASSWORD && !sameText(req.body?.password ?? '', config.PAIR_PASSWORD)) {
    return res.status(401).json({ error: 'Password tappu.' })
  }
  try {
    const code = await requestPairing(req.body?.number)
    res.json({ code })
  } catch (e) {
    res.status(400).json({ error: e.message || 'Pairing failed' })
  }
})

app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')))

const server = app.listen(config.PORT, '0.0.0.0', () => {
  console.log(`🌐 Web server on port ${config.PORT}`)
  startBot().catch((e) => console.error('startBot failed:', e))
})

// --- keep-alive: Render free web services sleep after 15 min without web traffic ---
if (config.PUBLIC_URL) {
  setInterval(() => {
    fetch(config.PUBLIC_URL + '/health').catch(() => {})
  }, 10 * 60 * 1000).unref()
  console.log(`💓 Keep-alive ping enabled → ${config.PUBLIC_URL}`)
}

const stop = async () => {
  await shutdown()
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 3000).unref()
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
process.on('unhandledRejection', (e) => console.error('unhandledRejection:', e))
process.on('uncaughtException', (e) => console.error('uncaughtException:', e))
