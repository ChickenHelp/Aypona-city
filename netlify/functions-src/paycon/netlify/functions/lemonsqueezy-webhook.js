// netlify/functions/lemonsqueezy-webhook.js
// ─────────────────────────────────────────────────────────────────
// Webhook Lemon Squeezy — vérifie HMAC SHA256 et déclenche emails
// URL publique : https://votre-site.netlify.app/api/webhooks/lemonsqueezy
// ─────────────────────────────────────────────────────────────────

import crypto from 'node:crypto';
import { sendConfirmationEmail } from './_lib/email.js';

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const signature = event.headers['x-signature'];
  const webhookSecret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    console.error('[ls-webhook] Signature ou secret manquant');
    return { statusCode: 400, body: 'Bad Request' };
  }

  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;

  // Vérification HMAC SHA256
  const hmac = crypto.createHmac('sha256', webhookSecret);
  const digest = hmac.update(rawBody).digest('hex');

  // Comparaison constant-time pour éviter les timing attacks
  const sigBuf = Buffer.from(signature, 'hex');
  const digestBuf = Buffer.from(digest, 'hex');

  if (sigBuf.length !== digestBuf.length || !crypto.timingSafeEqual(sigBuf, digestBuf)) {
    console.error('[ls-webhook] Signature invalide');
    return { statusCode: 401, body: 'Invalid signature' };
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch (err) {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const eventName = payload.meta?.event_name;
  console.log(`[ls-webhook] Événement reçu : ${eventName}`);

  try {
    switch (eventName) {
      case 'order_created': {
        await handleOrderCreated(payload.data);
        break;
      }

      case 'order_refunded':
        console.log(`[ls-webhook] Remboursement : ${payload.data.id}`);
        break;

      case 'subscription_created':
      case 'subscription_updated':
      case 'subscription_cancelled':
      case 'subscription_resumed':
      case 'subscription_expired':
      case 'subscription_paused':
      case 'subscription_unpaused':
        console.log(`[ls-webhook] Événement abonnement : ${eventName}`);
        break;

      case 'subscription_payment_success':
      case 'subscription_payment_failed':
      case 'subscription_payment_recovered':
        console.log(`[ls-webhook] Paiement abonnement : ${eventName}`);
        break;

      case 'license_key_created':
      case 'license_key_updated':
        console.log(`[ls-webhook] Clé de licence : ${eventName}`);
        break;

      default:
        console.log(`[ls-webhook] Événement non géré : ${eventName}`);
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ received: true }),
    };
  } catch (err) {
    console.error('[ls-webhook] Erreur de traitement :', err);
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};

async function handleOrderCreated(orderData) {
  const attrs = orderData.attributes || {};
  const customerEmail = attrs.user_email;
  const customerName = attrs.user_name || 'client';
  const orderId = attrs.identifier || orderData.id;
  const amount = (attrs.total || 0) / 100;
  const currency = (attrs.currency || 'EUR').toUpperCase();

  console.log(`[ls-webhook] Commande créée : ${orderId} pour ${customerEmail}`);

  if (!customerEmail) {
    console.warn('[ls-webhook] Pas d\'email client');
    return;
  }

  // Lemon Squeezy inclut les items directement dans first_order_item
  const items = attrs.first_order_item
    ? [
        {
          name: attrs.first_order_item.product_name,
          quantity: attrs.first_order_item.quantity || 1,
          amount: (attrs.first_order_item.price || 0) / 100,
        },
      ]
    : [];

  await sendConfirmationEmail({
    to: customerEmail,
    customerName,
    orderId,
    amount,
    currency,
    items,
    provider: 'lemonsqueezy',
  });
}
