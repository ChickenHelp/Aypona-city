// Strapi v4/v5 REST client. Uses populate=* to inline media + relations.
export async function fetchAllEntries({ baseUrl, apiToken, collection = 'products' }) {
  if (!baseUrl) throw new Error('Strapi baseUrl missing');
  const all = [];
  let page = 1;
  const pageSize = 100;

  while (true) {
    const url = `${baseUrl.replace(/\/$/, '')}/api/${collection}?populate=*&pagination[page]=${page}&pagination[pageSize]=${pageSize}`;
    const res = await fetch(url, {
      headers: apiToken ? { Authorization: `Bearer ${apiToken}` } : {}
    });
    if (!res.ok) throw new Error(`Strapi ${res.status}: ${await res.text()}`);
    const { data, meta } = await res.json();
    all.push(...data);
    if (!meta?.pagination || page >= meta.pagination.pageCount) break;
    page++;
  }
  return all;
}

export async function decrementStock({ baseUrl, apiToken, collection, id, by = 1 }) {
  if (!baseUrl || !apiToken) return { skipped: true };
  const get = await fetch(`${baseUrl}/api/${collection}/${id}`, {
    headers: { Authorization: `Bearer ${apiToken}` }
  }).then(r => r.json());
  const cur = get.data?.attributes?.stock ?? 0;
  const next = Math.max(0, cur - by);
  await fetch(`${baseUrl}/api/${collection}/${id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: { stock: next } })
  });
  return { newStock: next };
}
