// netlify/functions/_shared.js
//
// Common building blocks for the Burner licensing API:
//   • DB connection (Neon serverless driver, perfect fit for Functions)
//   • Cryptographically-strong code generation + Luhn-mod-32 checksum
//   • Constant-time auth, IP extraction, rate limiting
//   • JSON / CORS helpers

import { neon } from '@neondatabase/serverless'
import crypto from 'node:crypto'

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------
// Neon's serverless driver uses HTTP, so it works natively in Netlify Functions
// without connection-pool headaches. Tagged-template SQL gives us safe binding.
//
// We initialize lazily so this module can be imported (e.g. in tests) even
// without DATABASE_URL set — only DB-touching endpoints will fail in that case.

let _sql = null
function getSql() {
  if (_sql) return _sql
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured')
  }
  _sql = neon(process.env.DATABASE_URL)
  return _sql
}

// Proxy that forwards tagged-template calls to the real driver on first use.
export const sql = (...args) => getSql()(...args)

// ---------------------------------------------------------------------------
// Code format
// ---------------------------------------------------------------------------
// Crockford base32 alphabet — no I, L, O or U → unambiguous when read aloud
// or copied by hand.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

const OPERATOR_PREFIX = {
  cian: 'CIAN',
  cixi: 'CIXI',
  nina: 'NINA',
  liberty: 'LBTY',
}
const PREFIX_TO_OPERATOR = Object.fromEntries(
  Object.entries(OPERATOR_PREFIX).map(([k, v]) => [v, k])
)

/**
 * Format: OPER-XXXX-XXXX-XXXX-XXXX
 *   OPER  : operator prefix (CIAN, CIXI, NINA, LBTY) — no entropy, UX only
 *   XXXX×4: 16 chars from Crockford base32
 *           = 15 random + 1 Luhn-mod-32 checksum
 *           = 75 bits of entropy ≈ 3.8 × 10²² combinations
 *
 * That's vastly more than needed: even at 10 issued codes/sec for a century,
 * collision probability stays below 1 in 10¹⁵.
 */
export function generateCode(operatorId) {
  const prefix = OPERATOR_PREFIX[operatorId]
  if (!prefix) throw new Error(`Unknown operator: ${operatorId}`)

  const random = randomBase32(15)
  const check = luhnMod32(random)
  const body = random + check

  return [
    prefix,
    body.slice(0, 4),
    body.slice(4, 8),
    body.slice(8, 12),
    body.slice(12, 16),
  ].join('-')
}

/**
 * Validate a user-supplied code without hitting the DB:
 *   • format / length
 *   • known operator prefix
 *   • alphabet
 *   • Luhn-mod-32 checksum
 *
 * Lets us reject typos & garbage in <1 ms.
 */
export function parseCode(input) {
  if (typeof input !== 'string') {
    return { valid: false, reason: 'not_string' }
  }
  // Normalize: trim, uppercase, drop spaces (users will paste with whitespace)
  const normalized = input.trim().toUpperCase().replace(/\s+/g, '')

  const m = normalized.match(
    /^([A-Z]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/
  )
  if (!m) return { valid: false, reason: 'bad_format' }

  const [, prefix, g1, g2, g3, g4] = m
  const operatorId = PREFIX_TO_OPERATOR[prefix]
  if (!operatorId) return { valid: false, reason: 'unknown_operator' }

  const body = g1 + g2 + g3 + g4
  for (const c of body) {
    if (!ALPHABET.includes(c)) return { valid: false, reason: 'bad_alphabet' }
  }

  const random = body.slice(0, 15)
  const check = body[15]
  if (luhnMod32(random) !== check) {
    return { valid: false, reason: 'bad_checksum' }
  }

  return { valid: true, normalized, operatorId }
}

// --- internals -------------------------------------------------------------

function randomBase32(len) {
  // Each byte gives us 5 usable bits (we mask to 0..31).
  // Asking crypto for ~2× len bytes gives us plenty of safety margin.
  const out = []
  while (out.length < len) {
    const buf = crypto.randomBytes(len * 2)
    for (let i = 0; i < buf.length && out.length < len; i++) {
      out.push(ALPHABET[buf[i] & 0x1f])
    }
  }
  return out.join('')
}

function luhnMod32(input) {
  // Standard Luhn-mod-N. Catches all single-character typos
  // and most adjacent transpositions.
  const n = ALPHABET.length
  let factor = 2
  let sum = 0
  for (let i = input.length - 1; i >= 0; i--) {
    const cp = ALPHABET.indexOf(input[i])
    if (cp < 0) throw new Error(`Invalid char: ${input[i]}`)
    let addend = factor * cp
    factor = factor === 2 ? 1 : 2
    addend = Math.floor(addend / n) + (addend % n)
    sum += addend
  }
  return ALPHABET[(n - (sum % n)) % n]
}

// ---------------------------------------------------------------------------
// Hashing
// ---------------------------------------------------------------------------

/** Primary lookup key in the DB. */
export function hashCode(code) {
  return crypto
    .createHash('sha256')
    .update(code.trim().toUpperCase())
    .digest('hex')
}

/** Short, non-secret label kept in the DB for support / logs. */
export function codePrefix(code) {
  return `${code.slice(0, 9)}…`
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

/** Constant-time comparison — defeats timing attacks on token checks. */
export function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return crypto.timingSafeEqual(ab, bb)
}

export function checkBearer(req, expectedToken) {
  if (!expectedToken) return false
  const auth = req.headers.get('authorization') || ''
  if (!auth.startsWith('Bearer ')) return false
  return constantTimeEqual(auth.slice(7), expectedToken)
}

export function getClientIp(req) {
  return (
    req.headers.get('x-nf-client-connection-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  )
}

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------
// Simple sliding-window-ish counter stored in Postgres. Buckets the count
// into 5-minute windows so that a sudden burst is correctly attributed.
// Good enough up to ~thousands of req/min — replace with Upstash Redis if
// you need higher throughput.

export async function rateLimit(ip, endpoint, maxPerHour) {
  const now = new Date()
  const windowStart = new Date(now.getTime() - 60 * 60 * 1000)

  const rows = await sql`
    SELECT COALESCE(SUM(count), 0)::int AS total
    FROM rate_limits
    WHERE ip       = ${ip}
      AND endpoint = ${endpoint}
      AND window_start > ${windowStart.toISOString()}
  `
  const total = rows[0]?.total || 0
  if (total >= maxPerHour) {
    return { allowed: false, total, max: maxPerHour }
  }

  // Bucket by 5-minute slots
  const bucket = new Date(
    Math.floor(now.getTime() / (5 * 60 * 1000)) * 5 * 60 * 1000
  )
  await sql`
    INSERT INTO rate_limits (ip, endpoint, window_start, count)
    VALUES (${ip}, ${endpoint}, ${bucket.toISOString()}, 1)
    ON CONFLICT (ip, endpoint, window_start)
    DO UPDATE SET count = rate_limits.count + 1
  `
  return { allowed: true, total: total + 1, max: maxPerHour }
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

export function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  })
}

export function corsHeaders(origin, allowedOrigins) {
  const list = allowedOrigins || ['*']
  const allowed = list.includes('*') || list.includes(origin)
  return {
    'Access-Control-Allow-Origin': allowed ? origin || '*' : 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

export function parseList(envValue, fallback = ['*']) {
  if (!envValue) return fallback
  return envValue
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}
