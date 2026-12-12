import crypto from 'crypto'
import pino from 'pino'
import sharp from 'sharp'
import webp from 'node-webpmux'
import { downloadMediaMessage } from 'baileys'

const logger = pino({ level: 'silent' })

// Download the media of a message ({ key, message }) as a Buffer
export function download(sock, wamsg) {
  return downloadMediaMessage(wamsg, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage })
}

// Finds an image/sticker/video in the command message itself or in the message it replies to.
// Returns { kind, wamsg } or null
export function findMedia(ctx, kinds = ['imageMessage', 'stickerMessage', 'videoMessage']) {
  if (kinds.includes(ctx.type)) return { kind: ctx.type, wamsg: { key: ctx.m.key, message: ctx.msg } }
  const q = ctx.quoted
  if (q) {
    const t = Object.keys(q.message || {}).find((k) => kinds.includes(k))
    if (t) return { kind: t, wamsg: q }
  }
  return null
}

// Image buffer -> WhatsApp sticker (webp with pack name + author)
export async function toSticker(buffer, { pack, author, crop = false }) {
  const img = await sharp(buffer)
    .resize(512, 512, { fit: crop ? 'cover' : 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 80 })
    .toBuffer()

  const meta = {
    'sticker-pack-id': crypto.randomBytes(16).toString('hex'),
    'sticker-pack-name': pack,
    'sticker-pack-publisher': author,
    emojis: ['🤖']
  }
  const header = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x16, 0x00, 0x00, 0x00
  ])
  const json = Buffer.from(JSON.stringify(meta), 'utf8')
  const exif = Buffer.concat([header, json])
  exif.writeUIntLE(json.length, 14, 4)

  const image = new webp.Image()
  await image.load(img)
  image.exif = exif
  return image.save(null)
}

export const webpToPng = (buffer) => sharp(buffer).png().toBuffer()
