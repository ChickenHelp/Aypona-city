// Runs every day at 04:00 UTC (see netlify.toml). Re-pulls everything from
// configured sources to reconcile any missed webhooks.
import { getConfig, upsertProduct, appendLog } from '../../lib/store.js';
import { fetchAllEntries as ctfFetch } from '../../lib/contentful.js';
import { fetchAllEntries as strapiFetch } from '../../lib/strapi.js';
import { fromContentful, fromStrapi } from '../../lib/normalize.js';

export const handler = async () => {
  const cfg = await getConfig();
  let total = 0;

  if (cfg.contentful?.spaceId && cfg.contentful?.deliveryToken) {
    try {
      const entries = await ctfFetch(cfg.contentful);
      for (const e of entries) { await upsertProduct(fromContentful(e)); total++; }
      await appendLog({ level: 'ok', msg: `cron · contentful resync · ${entries.length} entries` });
    } catch (e) {
      await appendLog({ level: 'err', msg: `cron · contentful failed · ${e.message}` });
    }
  }

  if (cfg.strapi?.baseUrl) {
    try {
      const entries = await strapiFetch(cfg.strapi);
      for (const e of entries) { await upsertProduct(fromStrapi(e)); total++; }
      await appendLog({ level: 'ok', msg: `cron · strapi resync · ${entries.length} entries` });
    } catch (e) {
      await appendLog({ level: 'err', msg: `cron · strapi failed · ${e.message}` });
    }
  }

  return { statusCode: 200, body: JSON.stringify({ total }) };
};
