// netlify/functions/revoke.js
//
// Admin-only revocation. Marks an active code as revoked so it can no longer
// be redeemed. Useful for fraud, refunds, or manual cancellations.

import {
  sql,
  parseCode,
  hashCode,
  checkBearer,
  json,
} from './_shared.js'

const ADMIN_API_KEY = process.env.ADMIN_API_KEY

export default async (req) => {
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405)
  }
  if (!ADMIN_API_KEY || !checkBearer(req, ADMIN_API_KEY)) {
    return json({ error: 'unauthorized' }, 401)
  }

  const body = await req.json().catch(() => ({}))
  const { code, reason } = body || {}

  const parsed = parseCode(code)
  if (!parsed.valid) {
    return json({ error: 'invalid_format', detail: parsed.reason }, 400)
  }

  const hash = hashCode(parsed.normalized)
  const meta = JSON.stringify({
    revoke_reason: reason || null,
    revoked_at: new Date().toISOString(),
  })

  const rows = await sql`
    UPDATE codes
    SET status   = 'revoked',
        metadata = codes.metadata || ${meta}::jsonb
    WHERE code_hash = ${hash}
      AND status    = 'active'
    RETURNING operator_id, product_type, amount, expires_at
  `

  if (rows.length === 0) {
    return json({ ok: false, reason: 'not_active' }, 404)
  }
  return json({ ok: true, ...rows[0] })
}
