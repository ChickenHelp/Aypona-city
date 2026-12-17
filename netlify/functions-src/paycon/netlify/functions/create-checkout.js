// netlify/functions/create-checkout.js
// ─────────────────────────────────────────────────────────────────
// Crée une session de checkout (Stripe ou Lemon Squeezy)
// POST /api/checkout
// Body: { provider?, priceId?, variantId?, customerEmail?, successUrl?, cancelUrl? }
// ─────────────────────────────────────────────────────────────────

import Stripe from 'stripe';

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders(), body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: corsHeaders(), body: 'Method Not Allowed' };
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, headers: corsHeaders(), body: 'Invalid JSON' };
  }

  const provider = body.provider || process.env.PAYMENT_PROVIDER || 'stripe';
  const siteUrl = process.env.VITE_SITE_URL || `https://${event.headers.host}`;

  try {
    if (provider === 'stripe') {
      const url = await createStripeCheckout(body, siteUrl);
      return {
        statusCode: 200,
        headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, provider: 'stripe' }),
      };
    }

    if (provider === 'lemonsqueezy') {
      const url = await createLemonSqueezyCheckout(body);
      return {
        statusCode: 200,
        headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, provider: 'lemonsqueezy' }),
      };
    }

    return {
      statusCode: 400,
      headers: corsHeaders(),
      body: JSON.stringify({ error: `Provider non supporté : ${provider}` }),
    };
  } catch (err) {
    console.error('[checkout] Erreur :', err);
    return {
      statusCode: 500,
      headers: corsHeaders(),
      body: JSON.stringify({ error: err.message }),
    };
  }
};

async function createStripeCheckout(body, siteUrl) {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY non configurée');
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2024-10-28.acacia',
  });

  const priceId = body.priceId || process.env.STRIPE_DEFAULT_PRICE_ID;
  if (!priceId) {
    throw new Error('priceId manquant (et pas de STRIPE_DEFAULT_PRICE_ID)');
  }

  const session = await stripe.checkout.sessions.create({
    mode: body.mode || 'payment',
    line_items: [
      {
        price: priceId,
        quantity: body.quantity || 1,
      },
    ],
    customer_email: body.customerEmail,
    success_url: body.successUrl || `${siteUrl}/?status=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: body.cancelUrl || `${siteUrl}/?status=cancel`,
    automatic_tax: { enabled: false },
  });

  return session.url;
}

async function createLemonSqueezyCheckout(body) {
  const apiKey = process.env.LEMONSQUEEZY_API_KEY;
  const storeId = process.env.LEMONSQUEEZY_STORE_ID;
  const variantId = body.variantId || process.env.LEMONSQUEEZY_DEFAULT_VARIANT_ID;

  if (!apiKey) throw new Error('LEMONSQUEEZY_API_KEY non configurée');
  if (!storeId) throw new Error('LEMONSQUEEZY_STORE_ID non configurée');
  if (!variantId) throw new Error('variantId manquant');

  const response = await fetch('https://api.lemonsqueezy.com/v1/checkouts', {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.api+json',
      'Content-Type': 'application/vnd.api+json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      data: {
        type: 'checkouts',
        attributes: {
          checkout_data: {
            email: body.customerEmail,
          },
        },
        relationships: {
          store: { data: { type: 'stores', id: String(storeId) } },
          variant: { data: { type: 'variants', id: String(variantId) } },
        },
      },
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Lemon Squeezy API : ${response.status} — ${err}`);
  }

  const result = await response.json();
  return result.data?.attributes?.url;
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}
