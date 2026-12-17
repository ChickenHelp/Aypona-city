// netlify/functions/config-status.js
// ─────────────────────────────────────────────────────────────────
// Renvoie l'état de configuration au frontend (sans exposer les clés)
// GET /api/status
// ─────────────────────────────────────────────────────────────────

export const handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const host = event.headers.host;
  const protocol = event.headers['x-forwarded-proto'] || 'https';
  const baseUrl = `${protocol}://${host}`;

  const status = {
    provider: process.env.PAYMENT_PROVIDER || 'stripe',
    stripe: {
      configured: Boolean(process.env.STRIPE_SECRET_KEY),
      webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      mode: detectStripeMode(process.env.STRIPE_SECRET_KEY),
      hasDefaultPrice: Boolean(process.env.STRIPE_DEFAULT_PRICE_ID),
    },
    lemonsqueezy: {
      configured: Boolean(process.env.LEMONSQUEEZY_API_KEY),
      webhookConfigured: Boolean(process.env.LEMONSQUEEZY_WEBHOOK_SECRET),
      hasStore: Boolean(process.env.LEMONSQUEEZY_STORE_ID),
      hasDefaultVariant: Boolean(process.env.LEMONSQUEEZY_DEFAULT_VARIANT_ID),
    },
    email: {
      configured: Boolean(process.env.RESEND_API_KEY),
      from: process.env.EMAIL_FROM || null,
    },
    webhookUrls: {
      stripe: `${baseUrl}/api/webhooks/stripe`,
      lemonsqueezy: `${baseUrl}/api/webhooks/lemonsqueezy`,
    },
  };

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
    body: JSON.stringify(status),
  };
};

function detectStripeMode(key) {
  if (!key) return null;
  if (key.startsWith('sk_test_')) return 'test';
  if (key.startsWith('sk_live_')) return 'live';
  return 'unknown';
}
