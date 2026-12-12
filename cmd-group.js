import { jidDecode } from 'baileys'

const num = (jid) => jidDecode(jid)?.user || ''

// People the command is aimed at: @mentions first, otherwise the author of the replied message
function targets(ctx) {
  if (ctx.mentioned.length) return ctx.mentioned
  const p = ctx.quoted?.key?.participant
  return p ? [p] : []
}

const needTarget = (ctx) =>
  ctx.reply(`Yaarukku? Oruthara @mention pannunga or avanga message ku reply pannunga.\nExample: *${ctx.prefix}${ctx.command} @user*`)

async function change(ctx, action, done) {
  const list = targets(ctx)
  if (!list.length) return needTarget(ctx)
  const res = await ctx.sock.groupParticipantsUpdate(ctx.chat, list, action)
  const failed = res.filter((r) => String(r.status) !== '200')
  if (failed.length === res.length) return ctx.reply('❌ Mudiyala. WhatsApp reject panniduchu (admin rights check pannunga).')
  await ctx.sock.sendMessage(
    ctx.chat,
    { text: `${done} ${list.map((j) => '@' + num(j)).join(' ')}`, mentions: list },
    { quoted: ctx.m }
  )
}

export default [
  {
    name: 'tagall',
    alias: ['everyone'],
    category: 'group',
    desc: 'Ellarayum tag pannum',
    usage: '[message]',
    group: true,
    admin: true,
    async run(ctx) {
      const members = ctx.groupMeta.participants.map((p) => p.id)
      const lines = members.map((j) => `◦ @${num(j)}`).join('\n')
      await ctx.sock.sendMessage(
        ctx.chat,
        { text: `📢 *${ctx.text || 'Attention please!'}*\n\n${lines}`, mentions: members },
        { quoted: ctx.m }
      )
    }
  },
  {
    name: 'hidetag',
    alias: ['notify'],
    category: 'group',
    desc: 'Ellarukkum notification (tag theriyaadhu)',
    usage: '<message>',
    group: true,
    admin: true,
    async run(ctx) {
      const members = ctx.groupMeta.participants.map((p) => p.id)
      const text = ctx.text || ctx.quoted?.message?.conversation || ctx.quoted?.message?.extendedTextMessage?.text
      if (!text) return ctx.reply(`Message ezhudhunga: *${ctx.prefix}hidetag hello all*`)
      await ctx.sock.sendMessage(ctx.chat, { text, mentions: members })
    }
  },
  {
    name: 'kick',
    alias: ['remove'],
    category: 'group',
    desc: 'Member-a remove pannum',
    usage: '@user',
    group: true,
    admin: true,
    botAdmin: true,
    run: (ctx) => change(ctx, 'remove', '👢 Removed:')
  },
  {
    name: 'add',
    category: 'group',
    desc: 'Number-a group la add pannum',
    usage: '<number>',
    group: true,
    admin: true,
    botAdmin: true,
    async run(ctx) {
      const n = ctx.text.replace(/[^0-9]/g, '')
      if (n.length < 10) return ctx.reply(`Country code oda number podunga: *${ctx.prefix}add 919876543210*`)
      const res = await ctx.sock.groupParticipantsUpdate(ctx.chat, [`${n}@s.whatsapp.net`], 'add')
      const st = String(res?.[0]?.status)
      if (st === '200') return ctx.reply('✅ Added.')
      if (st === '403') return ctx.reply('⚠️ Avanga privacy settings la add panna mudiyadhu. Invite link anuppunga.')
      if (st === '408') return ctx.reply('⚠️ Avanga ippo thaan group-la irundhu veliya vandhaanga, konjam neram kazhichu try pannunga.')
      if (st === '409') return ctx.reply('ℹ️ Already group la irukkaanga.')
      await ctx.reply(`❌ Add aagala (status ${st}).`)
    }
  },
  {
    name: 'promote',
    category: 'group',
    desc: 'Admin aakkum',
    usage: '@user',
    group: true,
    admin: true,
    botAdmin: true,
    run: (ctx) => change(ctx, 'promote', '⬆️ Admin aakiyaachu:')
  },
  {
    name: 'demote',
    category: 'group',
    desc: 'Admin-la irundhu edukkum',
    usage: '@user',
    group: true,
    admin: true,
    botAdmin: true,
    run: (ctx) => change(ctx, 'demote', '⬇️ Admin removed:')
  },
  {
    name: 'mute',
    alias: ['close'],
    category: 'group',
    desc: 'Admin mattum pesalam',
    group: true,
    admin: true,
    botAdmin: true,
    async run(ctx) {
      await ctx.sock.groupSettingUpdate(ctx.chat, 'announcement')
      await ctx.reply('🔇 Group closed — ippo admins mattum message anuppalam.')
    }
  },
  {
    name: 'unmute',
    alias: ['open'],
    category: 'group',
    desc: 'Ellarum pesalam',
    group: true,
    admin: true,
    botAdmin: true,
    async run(ctx) {
      await ctx.sock.groupSettingUpdate(ctx.chat, 'not_announcement')
      await ctx.reply('🔊 Group opened — ellarum message anuppalam.')
    }
  },
  {
    name: 'link',
    alias: ['invite'],
    category: 'group',
    desc: 'Group invite link',
    group: true,
    admin: true,
    botAdmin: true,
    async run(ctx) {
      const code = await ctx.sock.groupInviteCode(ctx.chat)
      await ctx.reply(`🔗 https://chat.whatsapp.com/${code}`)
    }
  },
  {
    name: 'setname',
    category: 'group',
    desc: 'Group name maathum',
    usage: '<new name>',
    group: true,
    admin: true,
    botAdmin: true,
    async run(ctx) {
      if (!ctx.text) return ctx.reply(`Use: *${ctx.prefix}setname New Name*`)
      await ctx.sock.groupUpdateSubject(ctx.chat, ctx.text.slice(0, 100))
      await ctx.react('✅')
    }
  },
  {
    name: 'setdesc',
    category: 'group',
    desc: 'Group description maathum',
    usage: '<text>',
    group: true,
    admin: true,
    botAdmin: true,
    async run(ctx) {
      if (!ctx.text) return ctx.reply(`Use: *${ctx.prefix}setdesc your text*`)
      await ctx.sock.groupUpdateDescription(ctx.chat, ctx.text)
      await ctx.react('✅')
    }
  },
  {
    name: 'groupinfo',
    alias: ['ginfo'],
    category: 'group',
    desc: 'Group details',
    group: true,
    async run(ctx) {
      const g = ctx.groupMeta || (await ctx.sock.groupMetadata(ctx.chat))
      const admins = g.participants.filter((p) => p.admin).length
      await ctx.reply(
        `👥 *${g.subject}*\n\n` +
          `Members : ${g.participants.length}\n` +
          `Admins  : ${admins}\n` +
          `Created : ${g.creation ? new Date(g.creation * 1000).toLocaleDateString('en-IN') : '-'}\n` +
          `Only admins can send: ${g.announce ? 'Yes' : 'No'}\n\n` +
          `${g.desc || ''}`.trim()
      )
    }
  }
]
