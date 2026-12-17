import { getProduct, listProducts } from '../../lib/store.js';
import { ok, fail, preflight } from '../../lib/http.js';

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();
  const slug = event.queryStringParameters?.slug || event.path.split('/').pop();
  if (!slug) return fail('id required', 400);

  let product = await getProduct(slug);
  if (!product) {
    // fallback: search by sku
    const all = await listProducts();
    product = all.find(p => p.sku === slug);
  }
  if (!product) return fail('not found', 404);
  return ok({ product });
};
