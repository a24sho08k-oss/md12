// All settings come from environment variables (set them in Render → Environment).
// Local testing: copy .env.example to .env and run `node --env-file=.env index.js`

const list = (v) =>
  (v || '')
    .split(',')
    .map((s) => s.replace(/[^0-9]/g, ''))
    .filter(Boolean)

const config = {
  BOT_NAME: process.env.BOT_NAME || 'Tamil MD Bot',
  OWNER_NAME: process.env.OWNER_NAME || 'Owner',
  // Your number with country code, no + or spaces. Many owners: 919876543210,919812345678
  OWNER_NUMBER: list(process.env.OWNER_NUMBER),
  // One or more prefixes, e.g. ".,!" means both .menu and !menu work
  PREFIXES: (process.env.PREFIX || '.').split(',').map((s) => s.trim()).filter(Boolean),
  // public = everyone can use commands, private = only owner
  MODE: (process.env.MODE || 'public').toLowerCase() === 'private' ? 'private' : 'public',
  // Session string the bot sends you after pairing. Paste it in Render env.
  SESSION_ID: (process.env.SESSION_ID || '').trim(),
  // Optional: number to pair automatically on start (code shows in Render logs)
  PHONE_NUMBER: (process.env.PHONE_NUMBER || '').replace(/[^0-9]/g, ''),
  // Optional: password needed on the pairing web page
  PAIR_PASSWORD: process.env.PAIR_PASSWORD || '',
  STICKER_PACK: process.env.STICKER_PACK || 'Tamil MD Bot',
  STICKER_AUTHOR: process.env.STICKER_AUTHOR || 'WhatsApp Bot',
  AUTO_READ: (process.env.AUTO_READ || 'false').toLowerCase() === 'true',
  PORT: Number(process.env.PORT) || 3000,
  // Render sets this automatically; used for keep-alive self ping
  PUBLIC_URL: (process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || '').replace(/\/$/, ''),
  // .play (YouTube audio) settings
  PLAY_MAX_MINUTES: Number(process.env.PLAY_MAX_MINUTES) || 10,
  PLAY_MAX_MB: Number(process.env.PLAY_MAX_MB) || 20,
  YT_COOKIES: process.env.YT_COOKIES || '', // contents of a Netscape cookies.txt (or the same text base64-encoded)
  YTDLP_PATH: process.env.YTDLP_PATH || '', // use your own yt-dlp binary instead of auto-download
  YTDLP_ARGS: process.env.YTDLP_ARGS || '', // extra yt-dlp flags, space separated
  LOG_LEVEL: process.env.LOG_LEVEL || 'silent',
  AUTH_DIR: process.env.AUTH_DIR || './auth'
}

export default config
