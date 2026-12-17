import { getConfig, appendLog, getProduct, upsertProduct } from '../../lib/store.js';
import { tg } from '../../lib/telegram.js';
import { decrementStock as ctfDecrement } from '../../lib/contentful.js';
import { decrementStock as strapiDecrement } from '../../lib/strapi.js';
import { ok, fail } from '../../lib/http.js';

// Telegram update receiver. Handles:
//  - /start  → send Mini App button
//  - pre_checkout_query  → answer ok
//  - successful_payment  → write back stock decrement to source CMS
export const handler = async (event) => {
  let upd;
  try { upd = JSON.parse(event.body || '{}'); } catch { return fail('invalid json'); }

  const cfg = await getConfig();
  const botToken = cfg.telegram?.botToken;
  if (!botToken) return fail('telegram not configured', 500);
  const bot = tg(botToken);

  try {
    // /start
    if (upd.message?.text === '/start') {
      const chatId = upd.message.chat.id;
      const url = cfg.telegram?.miniAppUrl;
      await bot.call('sendMessage', {
        chat_id: chatId,
        text: 'Welcome — tap to open the shop.',
        reply_markup: url ? {
          inline_keyboard: [[{ text: '🛍  Open shop', web_app: { url } }]]
        } : undefined
      });
      return ok({ handled: 'start' });
    }

    // pre-checkout: must answer within 10s
    if (upd.pre_checkout_query) {
      await bot.call('answerPreCheckoutQuery', {
        pre_checkout_query_id: upd.pre_checkout_query.id,
        ok: true
      });
      return ok({ handled: 'pre_checkout' });
    }

    // successful payment → finalise stock write-back
    const sp = upd.message?.successful_payment;
    if (sp) {
      let payload = {};
      try { payload = JSON.parse(sp.invoice_payload); } catch {}
      const items = payload.items || [];

      for (const it of items) {
        const p = await getProduct(it.id);
        if (!p) continue;

        // Optimistic decrement was done at checkout; now propagate to source CMS.
        try {
          if (p.source === 'contentful') {
            await ctfDecrement({
              spaceId: cfg.contentful?.spaceId,
              mgmtToken: cfg.contentful?.mgmtToken,
              environment: cfg.contentful?.environment || 'master',
              entryId: p.nativeId,
              by: it.qty
            });
          } else if (p.source === 'strapi') {
            await strapiDecrement({
              baseUrl: cfg.strapi?.baseUrl,
              apiToken: cfg.strapi?.apiToken,
              collection: cfg.strapi?.collection || 'products',
              id: p.nativeId,
              by: it.qty
            });
          }
        } catch (err) {
          await appendLog({ level: 'warn', msg: `payment OK but CMS write-back failed for \`${p.sku}\` · ${err.message}` });
        }
      }

      await appendLog({
        level: 'ok',
        msg: `payment received · ${(sp.total_amount / 100).toFixed(2)} ${sp.currency} · ${items.length} line(s) · user \`${payload.user}\``
      });

      if (cfg.telegram?.adminChatId) {
        await bot.call('sendMessage', {
          chat_id: cfg.telegram.adminChatId,
          text: `💳 New order — ${(sp.total_amount / 100).toFixed(2)} ${sp.currency}\n${items.map(i => `• ${i.id} × ${i.qty}`).join('\n')}`
        });
      }
      return ok({ handled: 'payment' });
    }

    return ok({ ignored: true });
  } catch (e) {
    await appendLog({ level: 'err', msg: `telegram webhook · ${e.message}` });
    return fail(e.message, 500);
  }
};
