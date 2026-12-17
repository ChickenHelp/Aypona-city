// netlify/functions/leaderboard.js
// Global leaderboard for TURBO DRIFT, backed by Netlify Blobs.
// GET  /.netlify/functions/leaderboard       -> top 10 scores
// POST /.netlify/functions/leaderboard       -> body: { name, score, distance, cans }
//                                               returns updated top 10

import { getStore } from "@netlify/blobs";

const STORE_NAME = "turbo-drift-leaderboard";
const KEY = "scores";
const MAX_KEEP = 200;
const MAX_RETURN = 10;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...corsHeaders,
    },
  });
}

function sanitizeName(raw) {
  if (typeof raw !== "string") return "ANON";
  // Strip control chars, keep alnum + a few separators, uppercase
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[^\w \-_.]/g, "")
    .trim()
    .toUpperCase();
  return (cleaned.slice(0, 12) || "ANON");
}

function sanitizeNumber(n, max = 10_000_000) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return 0;
  return Math.min(Math.floor(v), max);
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const store = getStore({
    name: STORE_NAME,
    consistency: "strong",
  });

  if (req.method === "GET") {
    try {
      const scores = (await store.get(KEY, { type: "json" })) || [];
      return jsonResponse(scores.slice(0, MAX_RETURN));
    } catch (err) {
      return jsonResponse({ error: "fetch_failed", message: err.message }, 500);
    }
  }

  if (req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: "bad_json" }, 400);
    }

    const entry = {
      name: sanitizeName(body.name),
      score: sanitizeNumber(body.score),
      distance: sanitizeNumber(body.distance, 1_000_000_000),
      cans: sanitizeNumber(body.cans, 100_000),
      date: Date.now(),
    };

    // Light validation: require at least some score and reject obvious tampering
    if (entry.score <= 0) {
      return jsonResponse({ error: "score_required" }, 400);
    }

    try {
      const current = (await store.get(KEY, { type: "json" })) || [];
      current.push(entry);
      current.sort((a, b) => (b.score || 0) - (a.score || 0));
      const trimmed = current.slice(0, MAX_KEEP);
      await store.setJSON(KEY, trimmed);
      return jsonResponse(trimmed.slice(0, MAX_RETURN));
    } catch (err) {
      return jsonResponse({ error: "save_failed", message: err.message }, 500);
    }
  }

  return jsonResponse({ error: "method_not_allowed" }, 405);
};

export const config = {
  path: "/.netlify/functions/leaderboard",
};
