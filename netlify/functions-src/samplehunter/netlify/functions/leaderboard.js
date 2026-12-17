import { getStore } from "@netlify/blobs";

const MAX_NAME_LENGTH = 12;
const MAX_SCORE = 50000;
const MAX_LEADERBOARD = 200;
const VALID_MODES = ["genres", "artists"];
const NAME_REGEX = /^[A-Za-z0-9_-]{1,12}$/;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  let store;
  try {
    store = getStore("samplehunter-samplehunter");
  } catch (err) {
    return jsonResponse({ error: "Storage init failed: " + err.message }, 500);
  }

  try {
    if (req.method === "GET") {
      const url = new URL(req.url);
      const mode = url.searchParams.get("mode");
      const limitParam = parseInt(url.searchParams.get("limit") || "20", 10);
      const limit = Math.min(Math.max(1, limitParam || 20), 50);

      const all = (await store.get("scores", { type: "json" })) || [];

      let filtered = all;
      if (mode) {
        if (!VALID_MODES.includes(mode)) {
          return jsonResponse({ error: "Invalid mode" }, 400);
        }
        filtered = all.filter((s) => s.mode === mode);
      }

      filtered.sort((a, b) => b.score - a.score);
      filtered = filtered.slice(0, limit);

      return jsonResponse({ scores: filtered });
    }

    if (req.method === "POST") {
      let body;
      try {
        body = await req.json();
      } catch {
        return jsonResponse({ error: "Invalid JSON" }, 400);
      }

      const { name, score, mode } = body || {};

      if (typeof name !== "string" || !NAME_REGEX.test(name)) {
        return jsonResponse({ error: "Invalid name (1-12 chars, A-Z 0-9 _ -)" }, 400);
      }
      if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > MAX_SCORE) {
        return jsonResponse({ error: "Invalid score" }, 400);
      }
      if (!VALID_MODES.includes(mode)) {
        return jsonResponse({ error: "Invalid mode" }, 400);
      }

      const cleanName = name.toUpperCase().slice(0, MAX_NAME_LENGTH);
      const cleanScore = Math.floor(score);

      const all = (await store.get("scores", { type: "json" })) || [];
      const entry = {
        id: typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: cleanName,
        score: cleanScore,
        mode,
        ts: Date.now(),
      };
      all.push(entry);
      all.sort((a, b) => b.score - a.score);
      const trimmed = all.slice(0, MAX_LEADERBOARD);
      await store.setJSON("scores", trimmed);

      // Compute rank within the user's mode
      const modeScores = trimmed.filter((s) => s.mode === mode);
      const rank = modeScores.findIndex((s) => s.id === entry.id) + 1;

      return jsonResponse({ ok: true, rank: rank || null });
    }

    return jsonResponse({ error: "Method not allowed" }, 405);
  } catch (err) {
    return jsonResponse({ error: "Server error: " + err.message }, 500);
  }
};

export const config = {
  path: "/api/leaderboard",
};
