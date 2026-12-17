import { listProducts } from '../../lib/store.js';
import { ok, fail, preflight } from '../../lib/http.js';

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();
  try {
    const products = await listProducts();
    // Hide internal fields from public payload
    const safe = products.map(({ nativeId, ...rest }) => rest);
    return ok({ products: safe });
  } catch (e) {
    return fail(e.message, 500);
  }
};
