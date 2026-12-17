// GET /api/logs — recent error log entries

import type { Config, Context } from "@netlify/functions";
import { checkAuth, json, unauthorized } from "./_lib/auth.js";
import { listRecentErrors } from "./_lib/store.js";

export default async (req: Request, _ctx: Context): Promise<Response> => {
  if (!checkAuth(req, "dashboard")) return unauthorized();
  try {
    const url = new URL(req.url);
    const limit = Math.min(
      200,
      Math.max(1, Number(url.searchParams.get("limit") || 50)),
    );
    const items = await listRecentErrors(limit);
    return json({ items });
  } catch (err) {
    console.error("logs error", err);
    return json(
      { error: "logs failure", detail: (err as Error).message },
      { status: 500 },
    );
  }
};

export const config: Config = { path: "/api/logs" };
