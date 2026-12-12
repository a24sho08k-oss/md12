import { execFile } from 'child_process'
import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import config from './config.js'

// .play <song name | youtube link>  →  sends the audio in the chat.
// Uses yt-dlp (official binary from GitHub, downloaded automatically on Linux and refreshed every 12h).

const BIN_DIR = path.join(os.tmpdir(), 'ytdlp-bin')
const BIN = path.join(BIN_DIR, 'yt-dlp')
const MAX_AGE_MS = 12 * 60 * 60 * 1000
const YT_URL = /^https?:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\//i
const MIME = {
  m4a: 'audio/mp4', mp4: 'audio/mp4', mp3: 'audio/mpeg', aac: 'audio/aac',
  ogg: 'audio/ogg; codecs=opus', opus: 'audio/ogg; codecs=opus', wav: 'audio/wav'
}

let installing = null
let active = 0
const lastUse = new Map() // sender -> timestamp

// ---------- yt-dlp binary ----------
async function installYtDlp() {
  if (process.platform !== 'linux') throw new Error('Auto-install Linux la mattum work aagum. YTDLP_PATH set pannunga.')
  const file = process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux'
  const base = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/'
  const [sums, bin] = await Promise.all([
    fetch(base + 'SHA2-256SUMS', { signal: AbortSignal.timeout(30_000) }),
    fetch(base + file, { signal: AbortSignal.timeout(120_000) })
  ])
  if (!sums.ok || !bin.ok) throw new Error(`yt-dlp download failed (HTTP ${bin.status})`)
  const expected = (await sums.text())
    .split('\n')
    .map((l) => l.trim().split(/\s+/))
    .find((p) => p[1]?.replace(/^\*/, '') === file)?.[0]
  const buf = Buffer.from(await bin.arrayBuffer())
  const actual = crypto.createHash('sha256').update(buf).digest('hex')
  if (!expected || expected !== actual) throw new Error('yt-dlp checksum mismatch, download skipped')
  fs.mkdirSync(BIN_DIR, { recursive: true })
  fs.writeFileSync(BIN + '.new', buf, { mode: 0o755 })
  fs.renameSync(BIN + '.new', BIN)
  console.log('⬇️  yt-dlp updated')
}

async function ensureYtDlp() {
  if (config.YTDLP_PATH) return config.YTDLP_PATH
  const fresh = fs.existsSync(BIN) && Date.now() - fs.statSync(BIN).mtimeMs < MAX_AGE_MS
  if (fresh) return BIN
  installing ||= installYtDlp().finally(() => (installing = null))
  try {
    await installing
  } catch (e) {
    if (!fs.existsSync(BIN)) throw e
    console.error('yt-dlp update failed, using the old copy:', e.message)
  }
  return BIN
}

// warm up in the background so the first .play isn't slow
if (!config.YTDLP_PATH && process.platform === 'linux') {
  setTimeout(() => ensureYtDlp().catch((e) => console.error('yt-dlp prefetch failed:', e.message)), 20_000).unref()
}

// ---------- helpers ----------
function run(bin, args, cwd) {
  return new Promise((resolve) => {
    execFile(bin, args, { cwd, timeout: 150_000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) =>
      resolve({ err, out: `${stdout}\n${stderr}` })
    )
  })
}

function cookiesText() {
  const v = config.YT_COOKIES.trim()
  if (!v) return ''
  return v.includes('\t') || v.startsWith('#') ? v : Buffer.from(v, 'base64').toString('utf8')
}

const fmtDur = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '-')

function explain(out, killed) {
  if (killed) return '⌛ Romba neram aachu, cancel pannitten. Vera song try pannunga.'
  if (/does not pass filter/i.test(out))
    return `⏱️ Indha video romba neelam. Max *${config.PLAY_MAX_MINUTES} min* thaan allow.`
  if (/larger than max-filesize|max-filesize/i.test(out)) return `📦 File romba periyadhu (max ${config.PLAY_MAX_MB} MB).`
  if (/confirm your age|age.restricted/i.test(out)) return '🔞 Indha video age-restricted, download panna mudiyaadhu.'
  if (/confirm you.re not a bot|Sign in to confirm/i.test(out))
    return '😕 YouTube indha server-a block panniduchu (bot check). Konjam neram kazhichu try pannunga.\n_Owner: README la "YouTube block" section paarunga (YT_COOKIES)._'
  if (/Video unavailable|Private video|has been removed|not available/i.test(out)) return '❌ Indha video available illa.'
  if (/HTTP Error 429|Too Many Requests/i.test(out)) return '🚦 YouTube rate-limit panniduchu, konjam neram kazhichu try pannunga.'
  if (/Requested format is not available/i.test(out)) return '❌ Indha video-ku audio format kidaikkala.'
  return '❌ Song download aagala. Vera peru-la try pannunga.'
}

// ---------- command ----------
export default [
  {
    name: 'play',
    alias: ['song', 'yt', 'audio'],
    category: 'media',
    desc: 'Song peru / YouTube link → audio anuppum',
    usage: '<song name>',
    async run(ctx) {
      const query = ctx.text.replace(/\s+/g, ' ').trim().slice(0, 150)
      if (!query) return ctx.reply(`🎵 Song peru podunga.\nExample: *${ctx.prefix}play kannana kanne*`)
      if (/^https?:\/\//i.test(query) && !YT_URL.test(query)) return ctx.reply('YouTube link mattum support.')
      if (active >= 1) return ctx.reply('⏳ Innoru song download aagitu irukku, 30 second kazhichu try pannunga.')
      const last = lastUse.get(ctx.sender) || 0
      if (!ctx.isOwner && Date.now() - last < 20_000) return ctx.reply('⏳ 20 second kazhichu next song kelunga.')
      lastUse.set(ctx.sender, Date.now())
      if (lastUse.size > 1000) lastUse.clear()

      active++
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'play-'))
      try {
        await ctx.react('🔎')
        const bin = await ensureYtDlp()

        const base = [
          '--ignore-config', '--no-playlist', '--no-warnings', '--no-progress', '--no-mtime',
          '-f', 'ba[ext=m4a]/ba[acodec^=mp4a]/ba',
          '--max-filesize', `${config.PLAY_MAX_MB}M`,
          '--match-filters', `!is_live & duration<=?${config.PLAY_MAX_MINUTES * 60}`,
          '--socket-timeout', '20', '--retries', '2',
          '--write-info-json', '--cache-dir', path.join(dir, 'cache'),
          '-o', path.join(dir, 'song.%(ext)s')
        ]
        const cookies = cookiesText()
        if (cookies) {
          fs.writeFileSync(path.join(dir, 'cookies.txt'), cookies)
          base.push('--cookies', path.join(dir, 'cookies.txt'))
        }
        if (config.YTDLP_ARGS) base.push(...config.YTDLP_ARGS.split(/\s+/).filter(Boolean))
        const target = YT_URL.test(query) ? query : `ytsearch1:${query}`

        // newer yt-dlp needs a JS runtime for YouTube; Node is already here
        let res = await run(bin, [...base, '--js-runtimes', 'node', '--', target], dir)
        if (res.err && /no such option.*js-runtimes|unrecognized arguments.*js-runtimes/i.test(res.out)) {
          res = await run(bin, [...base, '--', target], dir)
        }

        const files = fs.readdirSync(dir).filter((f) => f.startsWith('song.') && !/\.(info\.json|part|ytdl)$/.test(f))
        if (!files.length) {
          console.error('play failed:', res.out.slice(-600))
          return ctx.reply(explain(res.out, res.err?.killed))
        }

        const file = path.join(dir, files[0])
        const ext = path.extname(file).slice(1).toLowerCase()
        const mimetype = MIME[ext]
        if (!mimetype) return ctx.reply('❌ Indha song format WhatsApp la play aagaadhu. Vera version try pannunga.')

        let info = {}
        try {
          info = JSON.parse(fs.readFileSync(path.join(dir, 'song.info.json'), 'utf8'))
        } catch {}
        const title = String(info.title || query).slice(0, 120)

        await ctx.reply(`🎵 *${title}*\n⏱️ ${fmtDur(info.duration)}${info.uploader ? ' · ' + info.uploader : ''}`)
        await ctx.sock.sendMessage(
          ctx.chat,
          {
            audio: { url: file },
            mimetype,
            fileName: `${title.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'song'}.${ext}`,
            ...(info.duration ? { seconds: Math.round(info.duration) } : {})
          },
          { quoted: ctx.m }
        )
        await ctx.react('✅')
      } catch (e) {
        console.error('play error:', e)
        await ctx.reply('❌ ' + (e.message || 'Song download aagala.'))
      } finally {
        active--
        fs.rm(dir, { recursive: true, force: true }, () => {})
      }
    }
  }
]
