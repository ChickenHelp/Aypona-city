// Tiny Telegram Bot API client + initData verification.
import crypto from 'node:crypto';

export function tg(token) {
  if (!token) throw new Error('Telegram bot token missing');
  const base = `https://api.telegram.org/bot${token}`;
  return {
    call: async (method, payload) => {
      const res = await fetch(`${base}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.ok) throw new Error(`Telegram ${method}: ${data.description}`);
      return data.result;
    }
  };
}

// Verify Telegram WebApp initData (HMAC-SHA256). Returns parsed user or null.
// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
export function verifyInitData(initData, botToken) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');

  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computed = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex');

  if (computed !== hash) return null;
  const user = params.get('user');
  return user ? JSON.parse(user) : { authed: true };
}
