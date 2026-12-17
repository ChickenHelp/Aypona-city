// Minimal Telegram Bot API client.
// Sends text messages with MarkdownV2 formatting.

const ESCAPE_RE = /[_*\[\]()~`>#+\-=|{}.!\\]/g;

function escapeMd(str: string): string {
  return str.replace(ESCAPE_RE, (c) => `\\${c}`);
}

export interface TelegramSendArgs {
  text: string;
  parseMode?: "MarkdownV2" | "HTML";
  silent?: boolean;
}

export async function sendTelegram(args: TelegramSendArgs): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    throw new Error(
      "Telegram credentials missing: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID",
    );
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const body = {
    chat_id: chatId,
    text: args.text,
    parse_mode: args.parseMode ?? "MarkdownV2",
    disable_web_page_preview: true,
    disable_notification: args.silent ?? false,
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Telegram API ${res.status}: ${detail}`);
  }
}

export interface AlertMessageArgs {
  siteLabel: string;
  scope: string; // 'global' or function name
  window: string;
  errorRate: number;
  threshold: number;
  invocations: number;
  errors: number;
}

export function buildAlertMessage(a: AlertMessageArgs): string {
  const pct = (n: number) => `${(n * 100).toFixed(2)}%`;
  const lines = [
    `🚨 *NETLIFY ALERT* — ${escapeMd(a.siteLabel)}`,
    ``,
    `Scope: \`${escapeMd(a.scope)}\``,
    `Window: \`${escapeMd(a.window)}\``,
    `Error rate: *${escapeMd(pct(a.errorRate))}* \\(threshold ${escapeMd(pct(a.threshold))}\\)`,
    `Errors: *${a.errors}* / ${a.invocations} invocations`,
    ``,
    `_${escapeMd(new Date().toISOString())}_`,
  ];
  return lines.join("\n");
}

export function buildTestMessage(siteLabel: string): string {
  const lines = [
    `✅ *NETLIFY OBSERVABILITY* — test alert`,
    ``,
    `Site: \`${escapeMd(siteLabel)}\``,
    `Time: ${escapeMd(new Date().toISOString())}`,
    ``,
    `_If you can read this, your Telegram setup is wired correctly\\._`,
  ];
  return lines.join("\n");
}
