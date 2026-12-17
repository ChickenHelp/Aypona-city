// netlify/functions/health.js
//
// Liveness probe. Confirms the Function deploys correctly AND can reach the
// database. Hit it from a browser to verify a deployment.

import { sql, json } from './_shared.js'

export default async () => {
  try {
    const rows = await sql`SELECT 1::int AS ok, NOW() AS now`
    return json({
      ok: true,
      db: rows.length > 0,
      time: rows[0]?.now,
      version: '1.0.0',
    })
  } catch (e) {
    return json({ ok: false, error: String(e?.message || e) }, 503)
  }
}
