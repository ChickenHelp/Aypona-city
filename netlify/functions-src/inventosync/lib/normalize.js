// Normalize CMS-specific entries into a canonical product shape consumed by the Mini App.
// Edit here to add custom field mappings.

const CONTENTFUL_PROTO = '//images.ctfassets.net'; // becomes https:// later

export function fromContentful(entry) {
  const f = entry.fields || {};
  const id = entry.sys.id;
  const imageUrl = f.image?.fields?.file?.url || f.images?.[0]?.fields?.file?.url;

  return {
    id: `cf_${id}`,
    nativeId: id,
    source: 'contentful',
    name: f.title || f.name || 'Untitled',
    sku: f.sku || id,
    price: typeof f.price === 'number' ? f.price : parseFloat(f.price) || 0,
    currency: f.currency || 'EUR',
    stock: typeof f.stock === 'number' ? f.stock : parseInt(f.stock, 10) || 0,
    description: f.description || '',
    category: f.category || null,
    image: imageUrl ? (imageUrl.startsWith('//') ? `https:${imageUrl}` : imageUrl) : null,
    cmsUpdatedAt: entry.sys.updatedAt
  };
}

export function fromStrapi(entry) {
  // Strapi v4 nests under attributes; v5 flattens. Handle both.
  const a = entry.attributes || entry;
  const id = entry.id;
  const imgData = a.image?.data || a.images?.data?.[0] || a.image;
  const imgAttr = imgData?.attributes || imgData;
  const imgUrl = imgAttr?.url || imgAttr?.formats?.large?.url || null;

  return {
    id: `st_${id}`,
    nativeId: String(id),
    source: 'strapi',
    name: a.title || a.name || 'Untitled',
    sku: a.sku || String(id),
    price: typeof a.price === 'number' ? a.price : parseFloat(a.price) || 0,
    currency: a.currency || 'EUR',
    stock: typeof a.stock === 'number' ? a.stock : parseInt(a.stock, 10) || 0,
    description: a.description || '',
    category: a.category || null,
    image: imgUrl,
    cmsUpdatedAt: a.updatedAt
  };
}
