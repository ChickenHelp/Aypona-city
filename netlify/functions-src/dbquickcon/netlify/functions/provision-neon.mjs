// POST /.netlify/functions/provision-neon
// body: { siteId, accountSlug, name, region, netlifyToken, neonToken }

import { setNetlifyEnv, jsonResponse } from './_lib.mjs'

export default async (req) => {
  if (req.method !== 'POST') return jsonResponse({ error: 'method not allowed' }, 405)

  let body
  try { body = await req.json() } catch { return jsonResponse({ error: 'invalid json' }, 400) }

  const { siteId, accountSlug, name, region, netlifyToken, neonToken } = body
  if (!siteId || !accountSlug || !name || !region || !netlifyToken || !neonToken) {
    return jsonResponse({ error: 'missing required fields' }, 400)
  }

  const steps = []

  try {
    steps.push({ level: 'info', msg: `[neon] POST /projects name="${name}" region=${region}` })

    const createRes = await fetch('https://console.neon.tech/api/v2/projects', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${neonToken}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        project: {
          name,
          region_id: region,
          pg_version: 16,
        },
      }),
    })

    if (!createRes.ok) {
      const t = await createRes.text()
      return jsonResponse({
        error: `neon api ${createRes.status}: ${t.slice(0, 300)}`,
        steps,
      }, 502)
    }

    const created = await createRes.json()
    const project = created.project
    const conn = created.connection_uris?.[0]
    if (!conn) {
      return jsonResponse({ error: 'no connection_uri returned by Neon', steps }, 502)
    }

    steps.push({ level: 'ok', msg: `[neon] project created id=${project.id}` })
    steps.push({ level: 'info', msg: `[neon] branch=${conn.connection_parameters?.role || 'main'} db=${conn.connection_parameters?.database || 'neondb'}` })

    const dbUrl = conn.connection_uri
    const pooledUrl = created.connection_uris?.find((u) => u.connection_uri.includes('-pooler'))?.connection_uri || dbUrl

    const vars = [
      { key: 'DATABASE_URL', value: pooledUrl },
      { key: 'DATABASE_URL_UNPOOLED', value: dbUrl },
      { key: 'NETLIFY_DATABASE_URL', value: pooledUrl }, // compat with @netlify/neon
    ]

    steps.push({ level: 'info', msg: `[netlify] PUT env vars on site ${siteId}` })
    await setNetlifyEnv({ accountSlug, siteId, netlifyToken, vars })
    steps.push({ level: 'ok', msg: `[netlify] ${vars.length} env vars linked` })

    return jsonResponse({
      ok: true,
      steps,
      meta: { projectId: project.id, region, provider: 'neon' },
      envVars: vars,
    })
  } catch (e) {
    steps.push({ level: 'err', msg: `exception: ${e.message}` })
    return jsonResponse({ error: e.message || 'unknown', steps }, 500)
  }
}
