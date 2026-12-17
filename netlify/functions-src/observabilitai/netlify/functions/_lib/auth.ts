// Lightweight bearer-token auth.
// Two scopes:
//   - dashboard: protects read endpoints used by the UI (DASHBOARD_TOKEN)
//   - intake:    protects the log intake endpoint (INTAKE_TOKEN)

type Scope = "dashboard" | "intake";

function expected(scope: Scope): string | undefined {
  return scope === "intake"
    ? process.env.INTAKE_TOKEN
    : process.env.DASHBOARD_TOKEN;
}

export function checkAuth(req: Request, scope: Scope): boolean {
  const token = expected(scope);
  // If no token configured, refuse — fail-closed.
  if (!token) return false;

  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim() === token;
  }
  // Allow ?token=xyz fallback (useful for log drain configs that don't support headers)
  const url = new URL(req.url);
  const q = url.searchParams.get("token");
  if (q && q === token) return true;

  return false;
}

export function unauthorized(): Response {
  return new Response(JSON.stringify({ error: "unauthorized" }), {
    status: 401,
    headers: { "content-type": "application/json" },
  });
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...(init.headers || {}),
    },
  });
}
