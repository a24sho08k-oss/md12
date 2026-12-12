export default [
  {
    name: 'mode',
    category: 'owner',
    desc: 'public / private mode',
    usage: '<public|private>',
    owner: true,
    async run({ reply, args, state, prefix }) {
      const v = args[0]?.toLowerCase()
      if (v !== 'public' && v !== 'private') return reply(`Use: *${prefix}mode public* or *${prefix}mode private*\nIppo: ${state.mode}`)
      state.mode = v
      await reply(`✅ Mode: *${v}*${v === 'private' ? '\n(owner mattum commands use panna mudiyum)' : ''}\n\n_Restart aana env la irukura MODE value-ku thirumbidum._`)
    }
  },
  {
    name: 'restart',
    category: 'owner',
    desc: 'Bot-a restart pannum',
    owner: true,
    async run({ reply }) {
      await reply('🔄 Restarting... 20 second la thirumba varen.')
      // Render restarts the service automatically when the process exits
      setTimeout(() => process.exit(0), 1500)
    }
  },
  {
    name: 'broadcast',
    alias: ['bc'],
    category: 'owner',
    desc: 'Ella groups kum message',
    usage: '<message>',
    owner: true,
    async run({ sock, reply, text, prefix }) {
      if (!text) return reply(`Use: *${prefix}broadcast your message*`)
      const groups = Object.keys(await sock.groupFetchAllParticipating())
      await reply(`📡 ${groups.length} groups ku anuppuren...`)
      let ok = 0
      for (const jid of groups) {
        try {
          await sock.sendMessage(jid, { text: `📢 *Broadcast*\n\n${text}` })
          ok++
        } catch {}
        await new Promise((r) => setTimeout(r, 2500)) // go slow, avoids WhatsApp spam flags
      }
      await reply(`✅ ${ok}/${groups.length} groups ku sent.`)
    }
  }
]
