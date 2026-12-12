import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { getContentType, isJidNewsletter, jidDecode, jidNormalizedUser } from 'baileys'
import config from './config.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// ---------- load commands from /commands ----------
export const commands = new Map() // name/alias -> command
export const commandList = [] // unique commands (for menu)

const cmdDir = __dirname
for (const file of fs.readdirSync(cmdDir).filter((f) => /^cmd-.+\.js$/.test(f))) {
  const mod = await import(pathToFileURL(path.join(cmdDir, file)).href)
  const items = Array.isArray(mod.default) ? mod.default : [mod.default]
  for (const c of items) {
    if (!c?.name || typeof c.run !== 'function') continue
    c.category = c.category || 'other'
    commandList.push(c)
    for (const n of [c.name, ...(c.alias || [])]) commands.set(n.toLowerCase(), c)
  }
}
console.log(`📚 Loaded ${commandList.length} commands`)

// ---------- helpers ----------
const userOf = (jid) => (jid ? jidDecode(jid)?.user : undefined)

export function unwrap(message) {
  let m = message
  for (let i = 0; i < 5 && m; i++) {
    const inner =
      m.ephemeralMessage?.message ||
      m.viewOnceMessage?.message ||
      m.viewOnceMessageV2?.message ||
      m.viewOnceMessageV2Extension?.message ||
      m.documentWithCaptionMessage?.message ||
      m.editedMessage?.message
    if (!inner) break
    m = inner
  }
  return m
}

function getText(msg, type) {
  return (
    msg.conversation ||
    msg.extendedTextMessage?.text ||
    msg.imageMessage?.caption ||
    msg.videoMessage?.caption ||
    msg.documentMessage?.caption ||
    msg.buttonsResponseMessage?.selectedButtonId ||
    msg.listResponseMessage?.singleSelectReply?.selectedRowId ||
    msg.templateButtonReplyMessage?.selectedId ||
    (type && msg[type]?.text) ||
    ''
  )
}

// ---------- main handler ----------
export async function handleMessage(sock, m, { state, getGroupMeta }) {
  if (!m.message || !m.key?.remoteJid) return
  const chat = m.key.remoteJid
  if (chat === 'status@broadcast' || isJidNewsletter(chat)) return

  // ignore anything older than the current connection
  const ts = Number(m.messageTimestamp || 0) * 1000
  if (state.connectedAt && ts && ts < state.connectedAt - 30_000) return

  const msg = unwrap(m.message)
  const type = getContentType(msg)
  if (!type || type === 'protocolMessage' || type === 'reactionMessage') return

  const body = getText(msg, type).trim()

  if (config.AUTO_READ && !m.key.fromMe) sock.readMessages([m.key]).catch(() => {})

  const prefix = config.PREFIXES.find((p) => body.startsWith(p))
  if (!prefix) return
  const [rawName, ...args] = body.slice(prefix.length).trim().split(/\s+/)
  const command = (rawName || '').toLowerCase()
  const cmd = commands.get(command)
  if (!cmd) return

  // ----- who sent it (handles new WhatsApp @lid ids) -----
  const isGroup = chat.endsWith('@g.us')
  const botJid = jidNormalizedUser(sock.user.id)
  const sender = m.key.fromMe ? botJid : jidNormalizedUser(isGroup ? m.key.participant : chat)
  const senderAlt = m.key.fromMe ? undefined : isGroup ? m.key.participantAlt : m.key.remoteJidAlt

  let senderPn = [sender, senderAlt].find((j) => j?.endsWith('@s.whatsapp.net'))
  if (!senderPn && sender?.endsWith('@lid')) {
    senderPn = await sock.signalRepository?.lidMapping?.getPNForLID(sender).catch(() => null)
  }
  const senderNumber = userOf(senderPn) || ''
  const botNumber = userOf(botJid)
  const isOwner = m.key.fromMe || senderNumber === botNumber || config.OWNER_NUMBER.includes(senderNumber)

  if (state.mode === 'private' && !isOwner) return

  const ctxInfo = msg[type]?.contextInfo
  const quoted = ctxInfo?.quotedMessage
    ? {
        key: {
          remoteJid: chat,
          id: ctxInfo.stanzaId,
          participant: ctxInfo.participant,
          fromMe: userOf(ctxInfo.participant) === botNumber || userOf(ctxInfo.participant) === userOf(sock.user.lid)
        },
        message: unwrap(ctxInfo.quotedMessage)
      }
    : null

  const reply = (text, extra = {}) => sock.sendMessage(chat, { text, ...extra }, { quoted: m })
  const react = (emoji) => sock.sendMessage(chat, { react: { text: emoji, key: m.key } }).catch(() => {})

  // ----- group / admin info (only fetched when needed) -----
  let groupMeta = null
  let isAdmin = false
  let isBotAdmin = false
  if (isGroup && (cmd.group || cmd.admin || cmd.botAdmin)) {
    groupMeta = await getGroupMeta(sock, chat)
    const senderIds = new Set([sender, senderAlt, senderPn].map(userOf).filter(Boolean))
    const botIds = new Set([sock.user.id, sock.user.lid].map(userOf).filter(Boolean))
    for (const p of groupMeta.participants) {
      if (!p.admin) continue
      const ids = [p.id, p.lid, p.phoneNumber].map(userOf).filter(Boolean)
      if (ids.some((id) => senderIds.has(id))) isAdmin = true
      if (ids.some((id) => botIds.has(id))) isBotAdmin = true
    }
  }

  if (cmd.owner && !isOwner) return reply('🔒 Idhu owner-ku mattum thaan.')
  if (cmd.group && !isGroup) return reply('👥 Indha command group la mattum thaan work aagum.')
  if (cmd.admin && !isAdmin && !isOwner) return reply('🛡️ Group admin mattum thaan use panna mudiyum.')
  if (cmd.botAdmin && !isBotAdmin) return reply('🤖 Bot-a first group admin aakkunga.')

  const ctx = {
    sock, m, msg, type, body, chat, sender, senderPn, senderNumber, isGroup, isOwner, isAdmin, isBotAdmin,
    groupMeta, quoted, mentioned: ctxInfo?.mentionedJid || [], args, text: args.join(' '),
    prefix, command, reply, react, state, config, commands: commandList
  }

  try {
    await cmd.run(ctx)
  } catch (e) {
    console.error(`command ${command} failed:`, e)
    await reply('❌ Error: ' + (e.message || e)).catch(() => {})
  }
}
