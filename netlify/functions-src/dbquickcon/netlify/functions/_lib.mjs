// Shared helper — set env vars on a Netlify site using the account-scoped env API.
// https://docs.netlify.com/api/get-started/#environment-variables

export async function setNetlifyEnv({ accountSlug, siteId, netlifyToken, vars }) {
  if (!accountSlug) throw new Error('accountSlug required')
  if (!siteId) throw new Error('siteId required')

  const url = `https://api.netlify.com/api/v1/accounts/${encodeURIComponent(accountSlug)}/env?site_id=${encodeURIComponent(siteId)}`
  const body = vars.map((v) => ({
    key: v.key,
    scopes: v.scopes || ['builds', 'functions', 'runtime', 'post_processing'],
    values: [{ value: String(v.value), context: 'all' }],
  }))

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${netlifyToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    // 409 = key already exists; retry per-key with PUT to update
    if (res.status === 409 || res.status === 422) {
      for (const v of vars) {
        const updateUrl = `https://api.netlify.com/api/v1/accounts/${encodeURIComponent(accountSlug)}/env/${encodeURIComponent(v.key)}?site_id=${encodeURIComponent(siteId)}`
        const upd = await fetch(updateUrl, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${netlifyToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            key: v.key,
            scopes: v.scopes || ['builds', 'functions', 'runtime', 'post_processing'],
            values: [{ value: String(v.value), context: 'all' }],
          }),
        })
        if (!upd.ok) {
          const t = await upd.text()
          throw new Error(`update env ${v.key} failed: ${upd.status} ${t.slice(0, 200)}`)
        }
      }
      return
    }
    const t = await res.text()
    throw new Error(`netlify env api ${res.status}: ${t.slice(0, 200)}`)
  }
}

export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}
