// POST /intake
// Receives log entries (Netlify Log Drain format or custom instrumentation)
// and persists them into 5-minute aggregate buckets.

import type { Config, Context } from "@netlify/functions";
import { checkAuth, json, unauthorized } from "./_lib/auth.js";
import { parseIntake } from "./_lib/parse.js";
import { recordEntries } from "./_lib/store.js";

export default async (req: Request, _ctx: Context): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }
  if (req.method !== "POST") {
    return json({ error: "method not allowed" }, { status: 405 });
  }
  if (!checkAuth(req, "intake")) return unauthorized();

  try {
    const entries = await parseIntake(req);
    if (entries.length === 0) {
      return json({ accepted: 0 });
    }
    await recordEntries(entries);
    return json({ accepted: entries.length });
  } catch (err) {
    console.error("intake error", err);
    return json(
      { error: "intake failure", detail: (err as Error).message },
      { status: 500 },
    );
  }
};

export const config: Config = {
  path: "/intake",
};
