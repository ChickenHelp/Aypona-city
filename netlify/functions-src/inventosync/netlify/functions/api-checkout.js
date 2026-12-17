import { getProduct, getConfig, appendLog, upsertProduct } from '../../lib/store.js';
import { tg, verifyInitData } from '../../lib/telegram.js';
import { ok, fail, preflight } from '../../lib/http.js';

// POST { items: [{ id, qty }], initData }
// Returns: { invoiceLink } — Mini App opens it via WebApp.openInvoice().
export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();
  if (event.httpMethod !== 'POST') return fail('POST only', 405);

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return fail('invalid json'); }

  const { items = [], initData } = body;
  if (!items.length) return fail('cart empty');

  const cfg = await getConfig();
  const botToken = cfg.telegram?.botToken;
  if (!botToken) return fail('Telegram not configured', 500);

  // Verify the request originates from a real Mini App session
  const user = verifyInitData(initData, botToken);
  if (!user) return fail('invalid initData', 401);

  // Resolve products & validate stock
  const lines = [];
  for (const it of items) {
    const p = await getProduct(it.id);
    if (!p) return fail(`unknown product ${it.id}`, 404);
    const qty = Math.max(1, Math.floor(it.qty || 1));
    if ((p.stock ?? 0) < qty) return fail(`insufficient stock for ${p.name}`, 409);
    lines.push({ p, qty });
  }

  const total = lines.reduce((a, l) => a + l.p.price * l.qty, 0);
  const currency = lines[0].p.currency || 'EUR';

  // Build invoice prices in *minor* units (cents)
  const prices = lines.map(l => ({
    label: `${l.p.name} × ${l.qty}`,
    amount: Math.round(l.p.price * l.qty * 100)
  }));

  const payload = JSON.stringify({
    user: user.id,
    items: lines.map(l => ({ id: l.p.id, qty: l.qty }))
  });

  const bot = tg(botToken);
  const link = await bot.call('createInvoiceLink', {
    title: lines.length === 1 ? lines[0].p.name : `Order · ${lines.length} items`,
    description: `Total ${total.toFixed(2)} ${currency}`,
    payload,
    provider_token: cfg.telegram?.providerToken || '', // empty = Telegram Stars
    currency: cfg.telegram?.providerToken ? currency : 'XTR',
    prices: cfg.telegram?.providerToken
      ? prices
      : [{ label: 'Total', amount: Math.max(1, Math.round(total)) }]
  });

  // Optimistic stock decrement (will be reconciled by next webhook / cron)
  for (const l of lines) {
    await upsertProduct({ ...l.p, stock: Math.max(0, l.p.stock - l.qty) });
  }

  await appendLog({
    level: 'ok',
    msg: `checkout · invoice created for user \`${user.id}\` · ${total.toFixed(2)} ${currency} · ${lines.length} line(s)`
  });

  return ok({ invoiceLink: link, total, currency });
};
