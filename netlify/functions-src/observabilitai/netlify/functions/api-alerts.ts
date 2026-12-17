// GET /api/alerts — alert history

import type { Config, Context } from "@netlify/functions";
import { checkAuth, json, unauthorized } from "./_lib/auth.js";
import { listAlerts } from "./_lib/store.js";

export default async (req: Request, _ctx: Context): Promise<Response> => {
  if (!checkAuth(req, "dashboard")) return unauthorized();
  try {
    const url = new URL(req.url);
    const limit = Math.min(
      500,
      Math.max(1, Number(url.searchParams.get("limit") || 100)),
    );
    const items = await listAlerts(limit);
    return json({ items });
  } catch (err) {
    console.error("alerts error", err);
    return json(
      { error: "alerts failure", detail: (err as Error).message },
      { status: 500 },
    );
  }
};

export const config: Config = { path: "/api/alerts" };
