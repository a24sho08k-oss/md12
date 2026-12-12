import { download, findMedia, toSticker, webpToPng } from './mediautil.js'

export default [
  {
    name: 'sticker',
    alias: ['s', 'stiker'],
    category: 'media',
    desc: 'Image-a sticker aakkum (image ku reply pannunga)',
    usage: '[crop]',
    async run(ctx) {
      const found = findMedia(ctx, ['imageMessage'])
      if (!found) return ctx.reply(`🖼️ Oru image ku reply pannunga (or image caption la *${ctx.prefix}sticker* nu podunga).`)
      await ctx.react('⏳')
      const buf = await download(ctx.sock, found.wamsg)
      const sticker = await toSticker(buf, {
        pack: ctx.config.STICKER_PACK,
        author: ctx.config.STICKER_AUTHOR,
        crop: ctx.args[0]?.toLowerCase() === 'crop'
      })
      await ctx.sock.sendMessage(ctx.chat, { sticker }, { quoted: ctx.m })
      await ctx.react('✅')
    }
  },
  {
    name: 'toimg',
    alias: ['toimage'],
    category: 'media',
    desc: 'Sticker-a image aakkum (sticker ku reply)',
    async run(ctx) {
      const found = findMedia(ctx, ['stickerMessage'])
      if (!found) return ctx.reply('🖼️ Oru sticker ku reply pannunga.')
      if (found.wamsg.message.stickerMessage?.isAnimated) return ctx.reply('Animated sticker support illa, normal sticker mattum.')
      const buf = await download(ctx.sock, found.wamsg)
      const image = await webpToPng(buf)
      await ctx.sock.sendMessage(ctx.chat, { image, caption: '✅ Done' }, { quoted: ctx.m })
    }
  }
]
