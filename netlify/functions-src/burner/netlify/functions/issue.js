// netlify/functions/issue.js
//
// Issue a new licensing code. Called by the Burner React app after the user
// validates an offer. The code itself is generated server-side, hashed, then
// returned in plaintext to the client EXACTLY ONCE.

import {
  sql,
  generateCode,
  hashCode,
  codePrefix,
  getClientIp,
  rateLimit,
  json,
  corsHeaders,
  parseList,
} from './_shared.js'

const ALLOWED_ORIGINS = parseList(process.env.ALLOWED_ISSUE_ORIGINS)
const RATE_LIMIT_PER_HOUR = parseInt(process.env.RATE_LIMIT_PER_HOUR || '20', 10)
const VALIDITY_DAYS = parseInt(process.env.CODE_VALIDITY_DAYS || '30', 10)

const VALID_OPERATORS = ['cian', 'cixi', 'nina', 'liberty']
const VALID_TYPES = ['subscription', 'recharge']

export default async (req) => {
  const origin = req.headers.get('origin') || ''
  const cors = corsHeaders(origin, ALLOWED_ORIGINS)

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors })
  }
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405, cors)
  }

  // ---- Rate limit per IP -------------------------------------------------
  const ip = getClientIp(req)
  const rl = await rateLimit(ip, 'issue', RATE_LIMIT_PER_HOUR)
  if (!rl.allowed) {
    return json(
      {
        error: 'rate_limited',
        message: `Limite de ${rl.max} émissions/heure dépassée.`,
        retry_after_minutes: 60,
      },
      429,
      cors
    )
  }

  // ---- Body ---------------------------------------------------------------
  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_json' }, 400, cors)
  }
  const { operator_id, product_type, amount } = body || {}

  if (!VALID_OPERATORS.includes(operator_id)) {
    return json({ error: 'invalid_operator' }, 400, cors)
  }
  if (!VALID_TYPES.includes(product_type)) {
    return json({ error: 'invalid_product_type' }, 400, cors)
  }
  if (product_type === 'recharge') {
    if (!Number.isInteger(amount) || amount <= 0 || amount > 1_000_000) {
      return json({ error: 'invalid_amount' }, 400, cors)
    }
  }

  // ---- Generate + insert (with collision retry) --------------------------
  // 75 bits of entropy → collision is astronomically unlikely, but the DB
  // UNIQUE constraint is the source of truth. Loop a few times just in case.
  const expiresAt = new Date(Date.now() + VALIDITY_DAYS * 24 * 60 * 60 * 1000)

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode(operator_id)
    const hash = hashCode(code)

    try {
      await sql`
        INSERT INTO codes (
          code_hash, code_prefix, operator_id, product_type,
          amount, expires_at, ip_issued
        )
        VALUES (
          ${hash}, ${codePrefix(code)}, ${operator_id}, ${product_type},
          ${product_type === 'recharge' ? amount : null},
          ${expiresAt.toISOString()}, ${ip}
        )
      `

      // ⚠️ This is the only moment the plaintext code ever leaves the server.
      return json(
        {
          ok: true,
          code,
          expires_at: expiresAt.toISOString(),
          operator_id,
          product_type,
          amount: product_type === 'recharge' ? amount : null,
        },
        200,
        cors
      )
    } catch (e) {
      // 23505 = unique_violation → collision, regenerate
      if (e?.code === '23505') continue
      console.error('[issue] insert failed', e)
      return json({ error: 'internal_error' }, 500, cors)
    }
  }

  return json({ error: 'collision_retry_exhausted' }, 500, cors)
}
