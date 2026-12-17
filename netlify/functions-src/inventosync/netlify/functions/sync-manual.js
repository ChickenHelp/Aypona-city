import { getConfig, upsertProduct, appendLog } from '../../lib/store.js';
import { fetchAllEntries as ctfFetch } from '../../lib/contentful.js';
import { fetchAllEntries as strapiFetch } from '../../lib/strapi.js';
import { fromContentful, fromStrapi } from '../../lib/normalize.js';
import { ok, fail, preflight } from '../../lib/http.js';

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();
  const body = event.body ? JSON.parse(event.body) : {};
  const source = body.source || event.queryStringParameters?.source;
  if (!['contentful', 'strapi'].includes(source)) return fail('source must be contentful|strapi');

  const cfg = await getConfig();
  let count = 0;

  try {
    if (source === 'contentful') {
      const entries = await ctfFetch(cfg.contentful || {});
      for (const e of entries) {
        await upsertProduct(fromContentful(e));
        count++;
      }
    } else {
      const entries = await strapiFetch(cfg.strapi || {});
      for (const e of entries) {
        await upsertProduct(fromStrapi(e));
        count++;
      }
    }
    await appendLog({ level: 'ok', msg: `manual resync · ${source} · ${count} product(s) ingested` });
    return ok({ count });
  } catch (e) {
    await appendLog({ level: 'err', msg: `manual resync · ${source} failed · ${e.message}` });
    return fail(e.message, 500);
  }
};
