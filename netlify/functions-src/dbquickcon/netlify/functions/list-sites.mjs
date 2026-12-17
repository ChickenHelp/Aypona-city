// GET /.netlify/functions/list-sites
// Header: x-netlify-token

export default async (req) => {
  if (req.method !== 'GET') {
    return json({ error: 'method not allowed' }, 405)
  }
  const token = req.headers.get('x-netlify-token')
  if (!token) return json({ error: 'missing x-netlify-token' }, 401)

  try {
    const res = await fetch('https://api.netlify.com/api/v1/sites?per_page=100', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) {
      const text = await res.text()
      return json({ error: `netlify api ${res.status}: ${text.slice(0, 200)}` }, res.status)
    }
    const data = await res.json()
    const sites = data.map((s) => ({
      id: s.id,
      name: s.name,
      url: s.url || s.ssl_url,
      account_slug: s.account_slug,
      created_at: s.created_at,
    }))
    return json({ sites })
  } catch (e) {
    return json({ error: e.message || 'unknown' }, 500)
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}
