// netlify/functions/stripe-webhook.js
// ─────────────────────────────────────────────────────────────────
// Webhook Stripe — vérifie la signature et déclenche les emails
// URL publique : https://votre-site.netlify.app/api/webhooks/stripe
// ─────────────────────────────────────────────────────────────────

import Stripe from 'stripe';
import { sendConfirmationEmail } from './_lib/email.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2024-10-28.acacia',
});

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const signature = event.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    console.error('[stripe-webhook] Signature ou secret manquant');
    return { statusCode: 400, body: 'Bad Request: signature missing' };
  }

  // Netlify peut encoder le body en base64 — on doit récupérer le RAW pour la signature
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;

  let stripeEvent;
  try {
    stripeEvent = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error('[stripe-webhook] Échec de la vérification :', err.message);
    return { statusCode: 400, body: `Webhook Error: ${err.message}` };
  }

  console.log(`[stripe-webhook] Événement reçu : ${stripeEvent.type}`);

  try {
    switch (stripeEvent.type) {
      case 'checkout.session.completed': {
        const session = stripeEvent.data.object;
        await handleCheckoutCompleted(session);
        break;
      }

      case 'payment_intent.succeeded': {
        const intent = stripeEvent.data.object;
        console.log(`[stripe-webhook] Paiement réussi : ${intent.id} (${intent.amount / 100} ${intent.currency})`);
        break;
      }

      case 'payment_intent.payment_failed': {
        const intent = stripeEvent.data.object;
        console.warn(`[stripe-webhook] Paiement échoué : ${intent.id} — ${intent.last_payment_error?.message}`);
        break;
      }

      case 'invoice.paid':
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        console.log(`[stripe-webhook] Événement abonnement : ${stripeEvent.type}`);
        break;

      default:
        console.log(`[stripe-webhook] Événement non géré : ${stripeEvent.type}`);
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ received: true }),
    };
  } catch (err) {
    console.error('[stripe-webhook] Erreur de traitement :', err);
    // On retourne quand même 200 pour ne pas que Stripe retente en boucle si l'erreur est métier
    // Pour les erreurs transitoires (DB down, etc.) renvoyer 500
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message }),
    };
  }
};

async function handleCheckoutCompleted(session) {
  const customerEmail = session.customer_details?.email || session.customer_email;
  const customerName = session.customer_details?.name || 'client';
  const amountTotal = (session.amount_total || 0) / 100;
  const currency = (session.currency || 'eur').toUpperCase();

  console.log(`[stripe-webhook] Checkout complété : ${session.id} pour ${customerEmail}`);

  if (!customerEmail) {
    console.warn('[stripe-webhook] Pas d\'email client — pas d\'envoi de confirmation');
    return;
  }

  // Récupère les line items pour le détail
  let items = [];
  try {
    const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 20 });
    items = lineItems.data.map((li) => ({
      name: li.description,
      quantity: li.quantity,
      amount: (li.amount_total || 0) / 100,
    }));
  } catch (err) {
    console.warn('[stripe-webhook] Impossible de récupérer les line items :', err.message);
  }

  await sendConfirmationEmail({
    to: customerEmail,
    customerName,
    orderId: session.id,
    amount: amountTotal,
    currency,
    items,
    provider: 'stripe',
  });
}
