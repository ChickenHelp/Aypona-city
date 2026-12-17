// POST /api/test-alert — sends a test Telegram message to verify wiring.

import type { Config, Context } from "@netlify/functions";
import { checkAuth, json, unauthorized } from "./_lib/auth.js";
import { getConfig } from "./_lib/store.js";
import { buildTestMessage, sendTelegram } from "./_lib/telegram.js";

export default async (req: Request, _ctx: Context): Promise<Response> => {
  if (!checkAuth(req, "dashboard")) return unauthorized();
  if (req.method !== "POST") {
    return json({ error: "method not allowed" }, { status: 405 });
  }
  try {
    const cfg = await getConfig();
    const text = buildTestMessage(cfg.siteLabel || "netlify-site");
    await sendTelegram({ text });
    return json({ ok: true });
  } catch (err) {
    console.error("test-alert error", err);
    return json(
      { ok: false, error: (err as Error).message },
      { status: 500 },
    );
  }
};

export const config: Config = { path: "/api/test-alert" };
