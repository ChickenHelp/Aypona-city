// netlify/functions/_lib/session.js
// Petit helper pour gérer les cookies de session signés (HMAC).
// On évite une vraie librairie JWT pour rester ultra-léger.

import crypto from 'node:crypto'

const COOKIE_NAME = 'pp_session'
const MAX_AGE = 60 * 60 * 24 * 7 // 7 jours

function getSecret() {
  const s = process.env.SESSION_SECRET
  if (!s || s.length < 16) {
    throw new Error('SESSION_SECRET manquant ou trop court (>= 16 caractères)')
  }
  return s
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64url')
}

function fromB64url(str) {
  return Buffer.from(str, 'base64url')
}

/** Crée un cookie signé contenant { userId, email, exp } */
export function createSession({ userId, email }) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE
  const payload = JSON.stringify({ userId, email, exp })
  const payloadB64 = b64url(payload)

  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(payloadB64)
    .digest()
  const sigB64 = b64url(sig)

  const value = `${payloadB64}.${sigB64}`
  const cookie = [
    `${COOKIE_NAME}=${value}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    `Max-Age=${MAX_AGE}`,
  ].join('; ')

  return { cookie, exp }
}

/** Renvoie un cookie qui efface la session. */
export function clearSessionCookie() {
  return [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Max-Age=0',
  ].join('; ')
}

/** Lit et vérifie le cookie de session. Renvoie le payload ou null. */
export function readSession(cookieHeader) {
  if (!cookieHeader) return null
  const match = cookieHeader.split(/;\s*/).find(c => c.startsWith(`${COOKIE_NAME}=`))
  if (!match) return null
  const value = match.slice(COOKIE_NAME.length + 1)
  const [payloadB64, sigB64] = value.split('.')
  if (!payloadB64 || !sigB64) return null

  const expected = crypto
    .createHmac('sha256', getSecret())
    .update(payloadB64)
    .digest()
  const provided = fromB64url(sigB64)

  if (
    expected.length !== provided.length ||
    !crypto.timingSafeEqual(expected, provided)
  ) {
    return null // signature invalide
  }

  let payload
  try {
    payload = JSON.parse(fromB64url(payloadB64).toString('utf8'))
  } catch {
    return null
  }

  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
    return null // expiré
  }

  return payload
}

export const COOKIE_NAME_EXPORT = COOKIE_NAME
