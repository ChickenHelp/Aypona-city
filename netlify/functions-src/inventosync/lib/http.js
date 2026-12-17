// Lightweight helpers used by every Netlify function.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Init-Data'
};

export const json = (body, status = 200) => ({
  statusCode: status,
  headers: { 'Content-Type': 'application/json', ...CORS },
  body: JSON.stringify(body)
});

export const ok = (data) => json({ ok: true, ...data });
export const fail = (msg, status = 400) => json({ ok: false, error: msg }, status);
export const preflight = () => ({ statusCode: 204, headers: CORS, body: '' });
