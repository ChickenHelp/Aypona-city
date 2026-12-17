// netlify/functions/verify.js
//
// Non-destructive code check. Lets Aypona Os display "this code grants you
// X" before the user commits, without consuming the code.

import {
  sql,
  parseCode,
  hashCode,
  checkBearer,
  json,
  corsHeaders,
  parseList,
} from './_shared.js'

const AYPONA_API_KEY = process.env.AYPONA_API_KEY
const ALLOWED_ORIGINS = parseList(process.env.ALLOWED_REDEEM_ORIGINS)

export default async (req) => {
  const origin = req.headers.get('origin') || ''
  const cors = corsHeaders(origin, ALLOWED_ORIGINS)

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors })
  }
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405, cors)
  }
  if (!checkBearer(req, AYPONA_API_KEY)) {
    return json({ error: 'unauthorized' }, 401, cors)
  }

  const body = await req.json().catch(() => ({}))
  const { code } = body || {}

  const parsed = parseCode(code)
  if (!parsed.valid) {
    return json({ ok: false, reason: 'invalid_format' }, 400, cors)
  }

  const hash = hashCode(parsed.normalized)
  const rows = await sql`
    SELECT status, expires_at, operator_id, product_type, amount
    FROM codes
    WHERE code_hash = ${hash}
    LIMIT 1
  `
  if (rows.length === 0) {
    return json({ ok: false, reason: 'unknown' }, 404, cors)
  }

  const r = rows[0]
  if (r.status === 'redeemed') return json({ ok: false, reason: 'already_used' }, 200, cors)
  if (r.status === 'revoked')  return json({ ok: false, reason: 'revoked' }, 200, cors)
  if (new Date(r.expires_at) <= new Date()) {
    return json({ ok: false, reason: 'expired' }, 200, cors)
  }

  return json(
    {
      ok: true,
      operator_id: r.operator_id,
      product_type: r.product_type,
      amount: r.amount,
      expires_at: r.expires_at,
    },
    200,
    cors
  )
}
