// Minimal Contentful Delivery API client.
// We use plain fetch — no SDK — to keep cold-starts fast.

const API = 'https://cdn.contentful.com';

export async function fetchAllEntries({ spaceId, deliveryToken, environment = 'master', contentType = 'product' }) {
  if (!spaceId || !deliveryToken) throw new Error('Contentful credentials missing');
  const all = [];
  let skip = 0;
  const limit = 100;

  while (true) {
    const url = `${API}/spaces/${spaceId}/environments/${environment}/entries?content_type=${contentType}&limit=${limit}&skip=${skip}&include=2`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${deliveryToken}` } });
    if (!res.ok) throw new Error(`Contentful ${res.status}: ${await res.text()}`);
    const data = await res.json();
    const assetMap = (data.includes?.Asset || []).reduce((m, a) => { m[a.sys.id] = a; return m; }, {});
    for (const e of data.items) all.push(hydrate(e, assetMap));
    if (data.items.length < limit) break;
    skip += limit;
  }
  return all;
}

// Hydrate asset references into the entry fields, in place.
function hydrate(entry, assets) {
  const f = entry.fields || {};
  for (const [k, v] of Object.entries(f)) {
    if (v?.sys?.linkType === 'Asset' && assets[v.sys.id]) {
      f[k] = assets[v.sys.id];
    } else if (Array.isArray(v)) {
      f[k] = v.map(x => x?.sys?.linkType === 'Asset' && assets[x.sys.id] ? assets[x.sys.id] : x);
    }
  }
  return entry;
}

// Optional write-back (decrement stock after a sale) — needs Management token.
export async function decrementStock({ spaceId, mgmtToken, environment, entryId, by = 1 }) {
  if (!mgmtToken) return { skipped: true };
  const base = `https://api.contentful.com/spaces/${spaceId}/environments/${environment}/entries/${entryId}`;
  const headers = { Authorization: `Bearer ${mgmtToken}`, 'Content-Type': 'application/vnd.contentful.management.v1+json' };

  const cur = await fetch(base, { headers }).then(r => r.json());
  const version = cur.sys.version;
  const locale = Object.keys(cur.fields.stock || { 'en-US': 0 })[0];
  const newVal = Math.max(0, (cur.fields.stock?.[locale] || 0) - by);
  cur.fields.stock = { ...(cur.fields.stock || {}), [locale]: newVal };

  const upd = await fetch(base, {
    method: 'PUT',
    headers: { ...headers, 'X-Contentful-Version': version },
    body: JSON.stringify({ fields: cur.fields })
  });
  if (!upd.ok) throw new Error(`Contentful write-back failed: ${upd.status}`);
  await fetch(`${base}/published`, {
    method: 'PUT',
    headers: { ...headers, 'X-Contentful-Version': version + 1 }
  });
  return { newStock: newVal };
}
