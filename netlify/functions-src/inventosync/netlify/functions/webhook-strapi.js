import { upsertProduct, deleteProduct, appendLog, getConfig } from '../../lib/store.js';
import { fromStrapi } from '../../lib/normalize.js';
import { ok, fail } from '../../lib/http.js';

// Strapi webhook → upsert/delete a product.
// Events: entry.create, entry.update, entry.publish, entry.unpublish, entry.delete
export const handler = async (event) => {
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return fail('invalid json'); }

  const cfg = await getConfig();
  const expectedColl = cfg.strapi?.collection || 'products';
  if (body.model && pluralize(body.model) !== expectedColl) {
    return ok({ skipped: true, reason: `not in ${expectedColl}` });
  }

  const ev = body.event;
  const entry = body.entry || {};
  const id = entry.id;
  if (!id) return fail('no entry id', 400);

  try {
    if (ev === 'entry.unpublish' || ev === 'entry.delete') {
      await deleteProduct(`st_${id}`);
      await appendLog({ level: 'warn', msg: `strapi · removed entry \`${id}\` (${ev})` });
      return ok({ deleted: true });
    }

    const product = fromStrapi(entry);
    await upsertProduct(product);
    await appendLog({
      level: 'ok',
      msg: `strapi · upserted \`${product.sku}\` · stock=${product.stock} · ${product.name}`
    });
    return ok({ product });
  } catch (e) {
    await appendLog({ level: 'err', msg: `strapi webhook failed · ${e.message}` });
    return fail(e.message, 500);
  }
};

const pluralize = (s) => s.endsWith('s') ? s : s + 's';
