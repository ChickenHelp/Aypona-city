// Persistent KV store backed by Netlify Blobs.
// Three logical stores: products, config, logs.
import { getStore } from '@netlify/blobs';

const ns = (name) => getStore({ name, consistency: 'strong' });

export const productStore = () => ns('products');
export const configStore = () => ns('config');
export const logStore = () => ns('logs');

// ---------- products ----------
export async function listProducts() {
  const store = productStore();
  const { blobs } = await store.list();
  const out = [];
  for (const { key } of blobs) {
    const p = await store.get(key, { type: 'json' });
    if (p) out.push(p);
  }
  return out.sort((a, b) => (b.syncedAt || 0).localeCompare(a.syncedAt || ''));
}

export async function getProduct(id) {
  return productStore().get(id, { type: 'json' });
}

export async function upsertProduct(product) {
  if (!product.id) throw new Error('product.id required');
  const enriched = { ...product, syncedAt: new Date().toISOString() };
  await productStore().setJSON(product.id, enriched);
  return enriched;
}

export async function deleteProduct(id) {
  await productStore().delete(id);
}

// ---------- config ----------
export async function getConfig() {
  return (await configStore().get('connections', { type: 'json' })) || {};
}

export async function setConfig(data) {
  await configStore().setJSON('connections', data);
  return data;
}

// ---------- logs ----------
const LOG_KEY = 'stream';

export async function appendLog(entry) {
  const store = logStore();
  const current = (await store.get(LOG_KEY, { type: 'json' })) || [];
  const next = [{ ts: new Date().toISOString(), ...entry }, ...current].slice(0, 500);
  await store.setJSON(LOG_KEY, next);
  return next[0];
}

export async function readLogs() {
  return (await logStore().get(LOG_KEY, { type: 'json' })) || [];
}
