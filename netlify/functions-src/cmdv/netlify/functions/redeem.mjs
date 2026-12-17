/**
 * ⌘V — /.netlify/functions/redeem
 *
 * Active une licence à partir d'un code à usage unique.
 * Les codes consommés sont enregistrés dans Netlify Blobs.
 *
 * POST { code, accountId, currentTier }
 *
 * Réponses :
 *   200 { ok: true, tier }                      → succès, code consommé
 *   400 { error: "invalid_body" | "missing_code" | "invalid_code" | "no_upgrade" }
 *   409 { error: "already_used", redeemedAt }   → code déjà utilisé
 *   503 { error: "store_unavailable" }          → Blobs indisponibles
 */

import { getStore } from "@netlify/blobs";

// ---------- Codes officiels (server-side, invisibles côté client) ----------
const CODES = {
  // Plus (10)
  "CMDV-PLUS-7K3R": "plus",
  "CMDV-PLUS-9MX4": "plus",
  "CMDV-PLUS-2H8B": "plus",
  "CMDV-PLUS-V5LA": "plus",
  "CMDV-PLUS-NQ4Z": "plus",
  "CMDV-PLUS-T6WP": "plus",
  "CMDV-PLUS-3DJC": "plus",
  "CMDV-PLUS-Y1FM": "plus",
  "CMDV-PLUS-X9KU": "plus",
  "CMDV-PLUS-R2EH": "plus",

  // Pro (10)
  "CMDV-PRO-A8TQ": "pro",
  "CMDV-PRO-K3NS": "pro",
  "CMDV-PRO-W6GD": "pro",
  "CMDV-PRO-Z4XY": "pro",
  "CMDV-PRO-M9PB": "pro",
  "CMDV-PRO-J7UR": "pro",
  "CMDV-PRO-F2VL": "pro",
  "CMDV-PRO-H5BE": "pro",
  "CMDV-PRO-Q1CM": "pro",
  "CMDV-PRO-D8KW": "pro",

  // Max (10)
  "CMDV-MAX-OMEGA1":   "max",
  "CMDV-MAX-AYPONA7":  "max",
  "CMDV-MAX-LEGEND9":  "max",
  "CMDV-MAX-INFINIT":  "max",
  "CMDV-MAX-MASTER0":  "max",
  "CMDV-MAX-SCUDERIA": "max",
  "CMDV-MAX-YANIS21":  "max",
  "CMDV-MAX-JEDDIVIP": "max",
  "CMDV-MAX-ALPHA88":  "max",
  "CMDV-MAX-NEXUS42":  "max"
};

// Rang des tiers — empêche les downgrades
const TIER_RANK = { free: 0, plus: 1, pro: 2, max: 3 };

// ---------- Helpers ----------
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      // Empêche le scraping/listing des codes via OPTIONS ou autre méthode
      "X-Robots-Tag": "noindex, nofollow"
    }
  });

// ---------- Handler ----------
export default async (req) => {
  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }

  const code = String(body?.code || "").trim().toUpperCase();
  const accountId = String(body?.accountId || "").trim().slice(0, 32);
  const currentTier = String(body?.currentTier || "free").trim();

  if (!code) return json({ error: "missing_code" }, 400);
  if (code.length > 64) return json({ error: "invalid_code" }, 400);

  const grantedTier = CODES[code];
  if (!grantedTier) {
    return json({ error: "invalid_code" }, 400);
  }

  // Anti-downgrade : on refuse SANS consommer le code
  const currentRank = TIER_RANK[currentTier] ?? 0;
  const grantedRank = TIER_RANK[grantedTier] ?? 0;
  if (grantedRank <= currentRank) {
    return json({
      error: "no_upgrade",
      currentTier,
      grantedTier
    }, 400);
  }

  // Vérification + consommation dans Blobs
  let store;
  try {
    store = getStore("cmdv-cmdv-redeemed");
  } catch (err) {
    console.error("[redeem] Blob store init failed:", err);
    return json({ error: "store_unavailable" }, 503);
  }

  let existing;
  try {
    existing = await store.get(code, { type: "json" });
  } catch (err) {
    console.error("[redeem] Blob get failed:", err);
    return json({ error: "store_unavailable" }, 503);
  }

  if (existing) {
    return json({
      error: "already_used",
      redeemedAt: existing.redeemedAt
    }, 409);
  }

  // Marquage comme consommé. Race condition possible (deux requêtes simultanées
  // sur le même code passent toutes deux le get nul) — acceptable ici.
  try {
    await store.setJSON(code, {
      accountId: accountId || "anonymous",
      tier: grantedTier,
      redeemedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error("[redeem] Blob set failed:", err);
    return json({ error: "store_unavailable" }, 503);
  }

  return json({ ok: true, tier: grantedTier });
};

export const config = {
  path: "/api/redeem"
};
