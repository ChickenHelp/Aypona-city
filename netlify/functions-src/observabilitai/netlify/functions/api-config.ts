// GET  /api/config — returns current observability config
// PUT  /api/config — updates configuration (partial merge)

import type { Config, Context } from "@netlify/functions";
import { checkAuth, json, unauthorized } from "./_lib/auth.js";
import { getConfig, saveConfig } from "./_lib/store.js";
import type { ObservabilityConfig } from "./_lib/types.js";

export default async (req: Request, _ctx: Context): Promise<Response> => {
  if (!checkAuth(req, "dashboard")) return unauthorized();

  try {
    if (req.method === "GET") {
      const cfg = await getConfig();
      return json(cfg);
    }
    if (req.method === "PUT" || req.method === "POST") {
      const body = (await req.json()) as Partial<ObservabilityConfig>;
      const saved = await saveConfig(body);
      return json(saved);
    }
    return json({ error: "method not allowed" }, { status: 405 });
  } catch (err) {
    console.error("config error", err);
    return json(
      { error: "config failure", detail: (err as Error).message },
      { status: 500 },
    );
  }
};

export const config: Config = { path: "/api/config" };
