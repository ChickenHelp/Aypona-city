// netlify/functions/_lib/email.js
// ─────────────────────────────────────────────────────────────────
// Module partagé d'envoi d'emails de confirmation via Resend
// Préfixe `_` pour que Netlify ne le déploie pas comme fonction
// ─────────────────────────────────────────────────────────────────

import { Resend } from 'resend';

const resend = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null;

const FROM_EMAIL = process.env.EMAIL_FROM || 'noreply@example.com';
const FROM_NAME = process.env.EMAIL_FROM_NAME || 'Boutique';

export async function sendConfirmationEmail({
  to,
  customerName,
  orderId,
  amount,
  currency,
  items = [],
  provider,
}) {
  if (!resend) {
    console.warn('[email] RESEND_API_KEY non configuré — email non envoyé');
    return { skipped: true };
  }

  const subject = `Confirmation de votre commande #${shortId(orderId)}`;
  const html = renderConfirmationHtml({
    customerName,
    orderId,
    amount,
    currency,
    items,
    provider,
  });
  const text = renderConfirmationText({
    customerName,
    orderId,
    amount,
    currency,
    items,
  });

  try {
    const result = await resend.emails.send({
      from: `${FROM_NAME} <${FROM_EMAIL}>`,
      to: [to],
      subject,
      html,
      text,
    });
    console.log(`[email] Envoyé à ${to} — id ${result.data?.id}`);
    return result;
  } catch (err) {
    console.error('[email] Erreur d\'envoi :', err);
    throw err;
  }
}

function shortId(id) {
  if (!id) return 'XXXX';
  return String(id).slice(-8).toUpperCase();
}

function formatAmount(amount, currency) {
  try {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: currency || 'EUR',
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

function renderConfirmationText({ customerName, orderId, amount, currency, items }) {
  const lines = [
    `Bonjour ${customerName},`,
    '',
    'Merci pour votre commande !',
    '',
    `Numéro de commande : ${orderId}`,
    `Montant : ${formatAmount(amount, currency)}`,
    '',
  ];

  if (items.length > 0) {
    lines.push('Détail :');
    items.forEach((item) => {
      lines.push(`  - ${item.name} × ${item.quantity} — ${formatAmount(item.amount, currency)}`);
    });
    lines.push('');
  }

  lines.push('Vous recevrez bientôt les informations de livraison ou d\'accès.');
  lines.push('');
  lines.push('À bientôt,');
  lines.push(FROM_NAME);

  return lines.join('\n');
}

function renderConfirmationHtml({ customerName, orderId, amount, currency, items, provider }) {
  const itemsHtml = items
    .map(
      (item) => `
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid #eee;">
          <div style="font-weight:500;color:#111;">${escapeHtml(item.name || 'Produit')}</div>
          <div style="font-size:13px;color:#666;">Quantité : ${item.quantity}</div>
        </td>
        <td style="padding:12px 0;border-bottom:1px solid #eee;text-align:right;font-weight:500;color:#111;">
          ${formatAmount(item.amount, currency)}
        </td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Confirmation de commande</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f0;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.05);">
          <tr>
            <td style="padding:32px 40px 24px;border-bottom:2px solid #111;">
              <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#999;margin-bottom:8px;">Confirmation</div>
              <div style="font-size:24px;font-weight:600;color:#111;">Commande reçue</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 40px;">
              <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Bonjour <strong>${escapeHtml(customerName)}</strong>,</p>
              <p style="margin:0 0 24px;font-size:16px;line-height:1.6;">
                Merci pour votre commande. Voici le récapitulatif :
              </p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
                <tr>
                  <td style="padding:8px 0;font-size:13px;color:#666;">Numéro</td>
                  <td style="padding:8px 0;text-align:right;font-family:'SF Mono',Menlo,monospace;font-size:13px;color:#111;">
                    ${escapeHtml(String(orderId))}
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 0;font-size:13px;color:#666;">Provider</td>
                  <td style="padding:8px 0;text-align:right;font-size:13px;color:#111;text-transform:capitalize;">
                    ${escapeHtml(provider || '—')}
                  </td>
                </tr>
              </table>

              ${
                items.length > 0
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">${itemsHtml}</table>`
                  : ''
              }

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;border-top:2px solid #111;padding-top:16px;">
                <tr>
                  <td style="padding-top:16px;font-size:14px;color:#111;">Total</td>
                  <td style="padding-top:16px;text-align:right;font-size:20px;font-weight:600;color:#111;">
                    ${formatAmount(amount, currency)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 40px;background:#fafafa;border-top:1px solid #eee;font-size:13px;color:#666;line-height:1.6;">
              Vous recevrez bientôt les informations de livraison ou d'accès à votre produit.
              Pour toute question, répondez simplement à cet email.
            </td>
          </tr>
        </table>
        <div style="margin-top:24px;font-size:12px;color:#999;">
          ${escapeHtml(FROM_NAME)} · Cet email vous a été envoyé suite à votre commande
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
