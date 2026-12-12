import fs from 'fs'
import path from 'path'
import zlib from 'zlib'

// SESSION_ID format:  MDBOT~<base64 of gzipped creds.json>
export const SESSION_PREFIX = 'MDBOT~'

export function encodeSession(authDir) {
  const creds = fs.readFileSync(path.join(authDir, 'creds.json'))
  return SESSION_PREFIX + zlib.gzipSync(creds, { level: 9 }).toString('base64')
}

// Writes creds.json from a SESSION_ID string. Returns true on success.
export function restoreSession(sessionId, authDir) {
  if (!sessionId) return false
  let raw = sessionId.trim()
  if (raw.includes('~')) raw = raw.slice(raw.indexOf('~') + 1)

  let json
  const buf = Buffer.from(raw, 'base64')
  try {
    json = zlib.gunzipSync(buf).toString('utf8')
  } catch {
    json = buf.toString('utf8') // plain base64 JSON also accepted
  }

  try {
    const parsed = JSON.parse(json)
    if (!parsed.noiseKey || !parsed.signedIdentityKey) throw new Error('not a creds file')
  } catch (e) {
    console.error('❌ SESSION_ID is invalid or broken:', e.message)
    return false
  }

  fs.mkdirSync(authDir, { recursive: true })
  fs.writeFileSync(path.join(authDir, 'creds.json'), json)
  return true
}

export function hasLocalCreds(authDir) {
  return fs.existsSync(path.join(authDir, 'creds.json'))
}

export function clearAuth(authDir) {
  fs.rmSync(authDir, { recursive: true, force: true })
}
