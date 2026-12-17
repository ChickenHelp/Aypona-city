// netlify/functions/redeem.js
//
// Server-to-server endpoint called by the Aypona Os backend.
// Performs an ATOMIC redemption: only succeeds if the code is currently
// active and not expired. The single UPDATE statement is the entire
// concurrency-safety story — Postgres will serialize the row lock for us.

import {
  sql,
  parseCode,
  hashCode,
  checkBearer,
  getClientIp,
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

  // ---- Server-to-server auth ---------------------------------------------
  if (!AYPONA_API_KEY) {
    console.error('[redeem] AYPONA_API_KEY is not configured')
    return json({ error: 'server_misconfigured' }, 500, cors)
  }
  if (!checkBearer(req, AYPONA_API_KEY)) {
    return json({ error: 'unauthorized' }, 401, cors)
  }

  // ---- Body ---------------------------------------------------------------
  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_json' }, 400, cors)
  }
  const { code, aysim_id } = body || {}

  // ---- Cheap offline rejection (saves DB hits on garbage input) ----------
  const parsed = parseCode(code)
  if (!parsed.valid) {
    return json(
      { ok: false, reason: 'invalid_format', detail: parsed.reason },
      400,
      cors
    )
  }

  const hash = hashCode(parsed.normalized)
  const ip = getClientIp(req)

  // ---- ATOMIC redemption -------------------------------------------------
  // The UPDATE…WHERE…RETURNING is the entire single-use guarantee:
  // Postgres locks the row, the WHERE clause re-checks status & expiry,
  // and if 1 row is returned the redemption succeeded — no race condition
  // is possible even with concurrent calls.
  const ok = await sql`
    UPDATE codes
    SET status      = 'redeemed',
        redeemed_at = NOW(),
        redeemed_by = ${aysim_id || null},
        ip_redeemed = ${ip}
    WHERE code_hash  = ${hash}
      AND status     = 'active'
      AND expires_at > NOW()
    RETURNING operator_id, product_type, amount, issued_at, expires_at
  `

  if (ok.length === 1) {
    const r = ok[0]
    return json(
      {
        ok: true,
        operator_id: r.operator_id,
        product_type: r.product_type,
        amount: r.amount,
        issued_at: r.issued_at,
      },
      200,
      cors
    )
  }

  // ---- Diagnose why it failed (server-to-server caller, safe to detail) --
  const why = await sql`
    SELECT status, (expires_at <= NOW()) AS is_expired
    FROM codes
    WHERE code_hash = ${hash}
    LIMIT 1
  `

  if (why.length === 0) {
    return json({ ok: false, reason: 'unknown' }, 404, cors)
  }
  const r = why[0]
  if (r.status === 'redeemed') {
    return json({ ok: false, reason: 'already_used' }, 409, cors)
  }
  if (r.status === 'revoked') {
    return json({ ok: false, reason: 'revoked' }, 410, cors)
  }
  if (r.is_expired) {
    return json({ ok: false, reason: 'expired' }, 410, cors)
  }
  return json({ ok: false, reason: 'unknown' }, 400, cors)
}
