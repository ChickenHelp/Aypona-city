// POST /.netlify/functions/provision-upstash
// body: { siteId, accountSlug, name, region, netlifyToken, upstashEmail, upstashApiKey }

import { setNetlifyEnv, jsonResponse } from './_lib.mjs'

export default async (req) => {
  if (req.method !== 'POST') return jsonResponse({ error: 'method not allowed' }, 405)

  let body
  try { body = await req.json() } catch { return jsonResponse({ error: 'invalid json' }, 400) }

  const { siteId, accountSlug, name, region, netlifyToken, upstashEmail, upstashApiKey } = body
  if (!siteId || !accountSlug || !name || !region || !netlifyToken || !upstashEmail || !upstashApiKey) {
    return jsonResponse({ error: 'missing required fields' }, 400)
  }

  const steps = []

  try {
    steps.push({ level: 'info', msg: `[upstash] POST /redis/database name="${name}" region=${region}` })

    const auth = Buffer.from(`${upstashEmail}:${upstashApiKey}`).toString('base64')

    const createRes = await fetch('https://api.upstash.com/v2/redis/database', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        name,
        region,
        tls: true,
      }),
    })

    if (!createRes.ok) {
      const t = await createRes.text()
      return jsonResponse({
        error: `upstash api ${createRes.status}: ${t.slice(0, 300)}`,
        steps,
      }, 502)
    }

    const db = await createRes.json()
    steps.push({ level: 'ok', msg: `[upstash] db created id=${db.database_id} endpoint=${db.endpoint}` })

    const restUrl = `https://${db.endpoint}`
    const redisUrl = `rediss://default:${db.password}@${db.endpoint}:${db.port}`

    const vars = [
      { key: 'UPSTASH_REDIS_REST_URL', value: restUrl },
      { key: 'UPSTASH_REDIS_REST_TOKEN', value: db.rest_token },
      { key: 'UPSTASH_REDIS_REST_READONLY_TOKEN', value: db.read_only_rest_token },
      { key: 'REDIS_URL', value: redisUrl },
    ]

    steps.push({ level: 'info', msg: `[netlify] PUT env vars on site ${siteId}` })
    await setNetlifyEnv({ accountSlug, siteId, netlifyToken, vars })
    steps.push({ level: 'ok', msg: `[netlify] ${vars.length} env vars linked` })

    return jsonResponse({
      ok: true,
      steps,
      meta: { databaseId: db.database_id, endpoint: db.endpoint, region, provider: 'upstash' },
      envVars: vars,
    })
  } catch (e) {
    steps.push({ level: 'err', msg: `exception: ${e.message}` })
    return jsonResponse({ error: e.message || 'unknown', steps }, 500)
  }
}
