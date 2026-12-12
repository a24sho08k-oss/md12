import fs from 'fs'
import path from 'path'
import pino from 'pino'
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  jidNormalizedUser,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState
} from 'baileys'
import config from './config.js'
import { clearAuth, encodeSession, hasLocalCreds, restoreSession } from './session.js'
import { handleMessage } from './handler.js'

const logger = pino({ level: config.LOG_LEVEL })

// Shared status (the web page reads this)
export const state = {
  status: 'idle', // idle | connecting | pairing | open | logged_out
  user: null,
  pairingCode: null,
  pairingNumber: null,
  lastError: null,
  connectedAt: null,
  startedAt: Date.now(),
  mode: config.MODE
}

let sock = null
let saveCredsFn = null
let waVersion = null
let justPaired = false
let retries = 0
let replacedCount = 0
let shuttingDown = false
let reconnectTimer = null
let pairingBusy = false

// small caches
const msgStore = new Map() // message id -> WAMessage (needed for re-send / retries)
const groupCache = new Map() // group jid -> { data, ts }
const GROUP_TTL = 5 * 60 * 1000

function remember(m) {
  if (!m?.key?.id || !m.message) return
  msgStore.set(m.key.id, m)
  if (msgStore.size > 500) msgStore.delete(msgStore.keys().next().value)
}

export async function getGroupMeta(s, jid) {
  const hit = groupCache.get(jid)
  if (hit && Date.now() - hit.ts < GROUP_TTL) return hit.data
  const data = await s.groupMetadata(jid)
  groupCache.set(jid, { data, ts: Date.now() })
  return data
}

function readCreds() {
  try {
    return JSON.parse(fs.readFileSync(path.join(config.AUTH_DIR, 'creds.json'), 'utf8'))
  } catch {
    return null
  }
}

async function getVersion() {
  if (waVersion) return waVersion
  try {
    const res = await Promise.race([
      fetchLatestBaileysVersion(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000))
    ])
    waVersion = res.version
  } catch {
    waVersion = undefined // Baileys falls back to its built-in version
  }
  return waVersion
}

function closeSocket() {
  if (!sock) return
  const old = sock
  sock = null
  try {
    old.ev.removeAllListeners('connection.update')
    old.ev.removeAllListeners('messages.upsert')
    old.ev.removeAllListeners('creds.update')
    old.end(undefined)
  } catch {}
}

async function startSocket() {
  clearTimeout(reconnectTimer)
  closeSocket()

  const { state: auth, saveCreds } = await useMultiFileAuthState(config.AUTH_DIR)
  saveCredsFn = saveCreds
  const version = await getVersion()

  const s = makeWASocket({
    ...(version ? { version } : {}),
    logger,
    browser: Browsers.macOS('Chrome'),
    auth: { creds: auth.creds, keys: makeCacheableSignalKeyStore(auth.keys, logger) },
    markOnlineOnConnect: false,
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
    getMessage: async (key) => msgStore.get(key.id)?.message || undefined,
    cachedGroupMetadata: async (jid) => {
      const hit = groupCache.get(jid)
      return hit && Date.now() - hit.ts < GROUP_TTL ? hit.data : undefined
    }
  })
  sock = s

  s.ev.on('creds.update', saveCreds)
  s.ev.on('connection.update', (u) => onConnectionUpdate(s, u).catch((e) => console.error('connection.update error:', e)))

  s.ev.on('messages.upsert', async ({ messages, type }) => {
    for (const m of messages) {
      remember(m)
      // 'notify' = new live messages (incl. ones you send from your own phone).
      // 'append' = bot's own sent messages / offline backlog → ignored for commands.
      if (type !== 'notify') continue
      handleMessage(s, m, { state, getGroupMeta }).catch((e) => console.error('handler error:', e))
    }
  })

  s.ev.on('groups.update', (updates) => updates.forEach((u) => u.id && groupCache.delete(u.id)))
  s.ev.on('group-participants.update', (u) => u.id && groupCache.delete(u.id))

  return s
}

async function onConnectionUpdate(s, { connection, lastDisconnect }) {
  if (s !== sock) return // event from an old socket

  if (connection === 'connecting' && state.status !== 'pairing') {
    state.status = 'connecting'
  }

  if (connection === 'open') {
    retries = 0
    replacedCount = 0
    state.status = 'open'
    state.user = { id: jidNormalizedUser(s.user?.id), name: s.user?.name || '' }
    state.connectedAt = Date.now()
    state.pairingCode = null
    state.pairingNumber = null
    state.lastError = null
    console.log(`✅ Connected as ${state.user.id}`)

    if (justPaired) {
      justPaired = false
      setTimeout(() => sendSessionToSelf(s).catch((e) => console.error('send session failed:', e)), 4000)
    }
    return
  }

  if (connection !== 'close') return

  const code = lastDisconnect?.error?.output?.statusCode
  const reason = DisconnectReason[code] || lastDisconnect?.error?.message || 'unknown'
  const registered = !!s.authState?.creds?.registered
  console.log(`⚠️  Connection closed (${code ?? '-'} ${reason})`)
  if (shuttingDown) return

  if (code === DisconnectReason.restartRequired) {
    // Normal right after you type the pairing code on your phone
    if (state.status === 'pairing' && registered) justPaired = true
    return reconnect(0)
  }

  if (code === DisconnectReason.loggedOut) {
    clearAuth(config.AUTH_DIR)
    state.status = 'logged_out'
    state.user = null
    state.lastError = 'Logged out from phone. Delete the old SESSION_ID in Render and pair again.'
    console.log('❌ ' + state.lastError)
    closeSocket()
    return
  }

  if (!registered) {
    // pairing code expired / not entered in time
    state.status = 'idle'
    state.pairingCode = null
    state.lastError = 'Pairing code expired. Please request a new code.'
    closeSocket()
    return
  }

  if (code === DisconnectReason.connectionReplaced) {
    // Another instance is using the same session (e.g. during a Render redeploy)
    replacedCount++
    if (replacedCount > 3) {
      state.status = 'idle'
      state.lastError = 'Session is open somewhere else (another bot server?). Stopped.'
      console.log('❌ ' + state.lastError)
      closeSocket()
      return
    }
    return reconnect(30000)
  }

  if (code === DisconnectReason.forbidden) {
    state.status = 'idle'
    state.lastError = 'WhatsApp refused this account (403). Check the number on your phone.'
    console.log('❌ ' + state.lastError)
    closeSocket()
    return
  }

  retries++
  state.status = 'connecting'
  reconnect(Math.min(60000, 2000 * 2 ** Math.min(retries, 5)))
}

function reconnect(ms) {
  clearTimeout(reconnectTimer)
  if (ms) console.log(`🔄 Reconnecting in ${Math.round(ms / 1000)}s...`)
  reconnectTimer = setTimeout(() => startSocket().catch((e) => {
    console.error('reconnect failed:', e)
    reconnect(10000)
  }), ms)
}

async function sendSessionToSelf(s) {
  if (saveCredsFn) await saveCredsFn()
  const sessionId = encodeSession(config.AUTH_DIR)
  const me = jidNormalizedUser(s.user.id)
  await s.sendMessage(me, { text: sessionId })
  await s.sendMessage(me, {
    text:
      `*${config.BOT_NAME} connected ✅*\n\n` +
      `Mela irukura message thaan unga *SESSION_ID*.\n\n` +
      `1. Adha full-aa copy pannunga\n` +
      `2. Render → your service → Environment → *SESSION_ID* nu add pannunga\n` +
      `3. Save pannina bot restart aagum, appuram eppavum login la irukkum\n\n` +
      `⚠️ Indha code-a yaarukkum share pannadheenga — idhu vechu unga WhatsApp-a control panna mudiyum.`
  })
  console.log('📩 SESSION_ID sent to your WhatsApp "Message yourself" chat.')
}

// Called from the web page (or PHONE_NUMBER env)
export async function requestPairing(rawNumber) {
  const number = String(rawNumber || '').replace(/[^0-9]/g, '')
  if (state.status === 'open') throw new Error('Bot is already connected.')
  if (number.length < 10 || number.length > 15) {
    throw new Error('Number tappu. Country code serthu podunga, e.g. 919876543210')
  }
  if (pairingBusy) throw new Error('Already generating a code, wait a few seconds.')
  pairingBusy = true

  try {
    clearAuth(config.AUTH_DIR) // fresh login
    state.status = 'pairing'
    state.pairingCode = null
    state.pairingNumber = number
    state.lastError = null

    const s = await startSocket()
    await waitUntilReady(s, 30000)
    const code = await s.requestPairingCode(number)
    state.pairingCode = code.match(/.{1,4}/g).join('-')
    console.log(`🔑 Pairing code for ${number}: ${state.pairingCode}`)
    return state.pairingCode
  } catch (e) {
    state.status = 'idle'
    state.pairingCode = null
    state.lastError = e.message
    closeSocket()
    throw e
  } finally {
    pairingBusy = false
  }
}

// Wait until WhatsApp's server is ready to accept a pairing request
function waitUntilReady(s, timeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error('WhatsApp server did not respond, try again.')), timeout)
    const listener = (u) => {
      if (u.qr) done()
      else if (u.connection === 'close') done(new Error('Connection closed before pairing, try again.'))
    }
    function done(err) {
      clearTimeout(timer)
      s.ev.off('connection.update', listener)
      err ? reject(err) : resolve()
    }
    s.ev.on('connection.update', listener)
  })
}

export async function startBot() {
  if (!hasLocalCreds(config.AUTH_DIR) && config.SESSION_ID) {
    if (restoreSession(config.SESSION_ID, config.AUTH_DIR)) console.log('📦 Session restored from SESSION_ID')
  }

  const creds = readCreds()
  if (creds?.registered) {
    console.log('🔌 Logging in with saved session...')
    state.status = 'connecting'
    await startSocket()
    return
  }

  if (creds) clearAuth(config.AUTH_DIR) // half-finished pairing, start clean

  if (config.PHONE_NUMBER) {
    try {
      const code = await requestPairing(config.PHONE_NUMBER)
      console.log(`\n==============================\n  PAIRING CODE: ${code}\n==============================\n`)
    } catch (e) {
      console.error('Pairing failed:', e.message)
    }
    return
  }

  console.log('🔗 Not logged in. Open your bot URL in a browser to get a pairing code.')
}

export function getSock() {
  return sock
}

export async function shutdown() {
  shuttingDown = true
  clearTimeout(reconnectTimer)
  closeSocket()
}
