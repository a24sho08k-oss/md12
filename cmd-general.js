const fmtUptime = (s) => {
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  return `${d ? d + 'd ' : ''}${h}h ${m}m ${Math.floor(s % 60)}s`
}

const CATEGORY_TITLES = {
  general: '🧭 GENERAL',
  media: '🎨 MEDIA',
  group: '👥 GROUP',
  fun: '🎲 FUN',
  owner: '👑 OWNER'
}

export default [
  {
    name: 'ping',
    alias: ['speed'],
    category: 'general',
    desc: 'Bot speed check',
    async run({ sock, chat, m }) {
      const t = Date.now()
      const sent = await sock.sendMessage(chat, { text: '🏓 Pinging...' }, { quoted: m })
      await sock.sendMessage(chat, { text: `🏓 Pong! *${Date.now() - t} ms*`, edit: sent.key })
    }
  },
  {
    name: 'alive',
    alias: ['bot'],
    category: 'general',
    desc: 'Check bot is online',
    async run({ reply, config, state }) {
      await reply(
        `✅ *${config.BOT_NAME}* online la irukken!\n\n` +
          `⏱️ Uptime: ${fmtUptime(process.uptime())}\n` +
          `🌐 Mode: ${state.mode}\n` +
          `💬 Type *${config.PREFIXES[0]}menu* to see commands`
      )
    }
  },
  {
    name: 'runtime',
    alias: ['uptime'],
    category: 'general',
    desc: 'How long the bot is running',
    async run({ reply }) {
      await reply(`⏱️ Bot running: *${fmtUptime(process.uptime())}*`)
    }
  },
  {
    name: 'owner',
    alias: ['creator'],
    category: 'general',
    desc: 'Owner contact',
    async run({ sock, chat, m, config, reply }) {
      const num = config.OWNER_NUMBER[0]
      if (!num) return reply('Owner number set aagala (OWNER_NUMBER env).')
      const vcard =
        'BEGIN:VCARD\nVERSION:3.0\n' +
        `FN:${config.OWNER_NAME}\nTEL;type=CELL;type=VOICE;waid=${num}:+${num}\nEND:VCARD`
      await sock.sendMessage(chat, { contacts: { displayName: config.OWNER_NAME, contacts: [{ vcard }] } }, { quoted: m })
    }
  },
  {
    name: 'menu',
    alias: ['help', 'commands'],
    category: 'general',
    desc: 'Show all commands',
    async run({ reply, config, commands, prefix, state, isOwner }) {
      const groups = {}
      for (const c of commands) {
        if (c.hidden) continue
        if (c.category === 'owner' && !isOwner) continue
        ;(groups[c.category] ||= []).push(c)
      }
      let text =
        `╭━━〔 *${config.BOT_NAME}* 〕━━⬣\n` +
        `┃ 👑 Owner : ${config.OWNER_NAME}\n` +
        `┃ 🌐 Mode  : ${state.mode}\n` +
        `┃ ⏱️ Uptime: ${fmtUptime(process.uptime())}\n` +
        `┃ 🔣 Prefix: ${config.PREFIXES.join('  ')}\n` +
        `╰━━━━━━━━━━━━━━⬣\n`
      for (const [cat, list] of Object.entries(groups)) {
        text += `\n*${CATEGORY_TITLES[cat] || cat.toUpperCase()}*\n`
        for (const c of list) text += `  ◦ ${prefix}${c.name}${c.usage ? ' ' + c.usage : ''} — ${c.desc || ''}\n`
      }
      await reply(text.trim())
    }
  }
]
