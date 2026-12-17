import { getConfig, upsertProduct, deleteProduct, appendLog } from '../../lib/store.js';
import { fromContentful } from '../../lib/normalize.js';
import { ok, fail } from '../../lib/http.js';

// Contentful webhook → upsert/delete one product.
// Expected topics: ContentManagement.Entry.publish / unpublish / delete
export const handler = async (event) => {
  const topic = event.headers['x-contentful-topic'] || '';
  let payload;
  try { payload = JSON.parse(event.body || '{}'); } catch { return fail('invalid json'); }

  const cfg = await getConfig();
  const expectedType = cfg.contentful?.contentType || 'product';
  const entryType = payload?.sys?.contentType?.sys?.id;
  if (entryType && entryType !== expectedType) {
    return ok({ skipped: true, reason: `not a ${expectedType}` });
  }

  const id = payload?.sys?.id;
  if (!id) return fail('no entry id', 400);

  try {
    if (topic.includes('unpublish') || topic.includes('delete')) {
      await deleteProduct(`cf_${id}`);
      await appendLog({ level: 'warn', msg: `contentful · removed entry \`${id}\` (${topic})` });
      return ok({ deleted: true });
    }

    // publish / save → flatten & upsert.
    // Contentful payload puts each field as { 'en-US': value }; collapse to value.
    const flat = { ...payload, fields: collapseLocale(payload.fields || {}) };
    const product = fromContentful(flat);
    await upsertProduct(product);
    await appendLog({
      level: 'ok',
      msg: `contentful · upserted \`${product.sku}\` · stock=${product.stock} · ${product.name}`
    });
    return ok({ product });
  } catch (e) {
    await appendLog({ level: 'err', msg: `contentful webhook failed · ${e.message}` });
    return fail(e.message, 500);
  }
};

// Collapse first locale of each field: { title: { 'en-US': 'X' } } → { title: 'X' }
function collapseLocale(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const keys = Object.keys(v);
      const looksLocale = keys.length && keys.every(k => /^[a-z]{2}(-[A-Z]{2})?$/.test(k));
      out[k] = looksLocale ? v[keys[0]] : v;
    } else out[k] = v;
  }
  return out;
}
