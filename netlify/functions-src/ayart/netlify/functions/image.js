// netlify/functions/image.js
// Proxy image — gen.pollinations.ai (nouveau endpoint unifié).
// Utilise POLLINATIONS_KEY (clé secrète sk_) si définie → pas de rate limit, pas de watermark.
// Sans clé : tente le tier anonyme (limité, peut échouer).

exports.handler = async (event) => {
  const p = event.queryStringParameters || {};
  const prompt = (p.prompt || "").toString().slice(0, 1500).trim();
  if (!prompt) {
    return { statusCode: 400, body: JSON.stringify({ error: "Prompt requis" }) };
  }

  const model = (p.model || "flux").toString().replace(/[^a-z0-9.\-]/gi, "");
  const width = parseInt(p.width, 10) || 1024;
  const height = parseInt(p.height, 10) || 1024;
  const seed = (p.seed || "").toString().replace(/[^0-9]/g, "") || String(Date.now());

  const qs = new URLSearchParams({
    model,
    width: String(width),
    height: String(height),
    seed,
  });
  const url = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?${qs}`;

  const headers = {};
  if (process.env.POLLINATIONS_KEY) {
    headers.Authorization = `Bearer ${process.env.POLLINATIONS_KEY}`;
  }

  try {
    const res = await fetch(url, { headers });
    if (!res.ok) {
      let detail = "";
      try { detail = (await res.text()).slice(0, 200); } catch {}
      const map = {
        401: "Clé Pollinations manquante/invalide (ajoute POLLINATIONS_KEY).",
        402: "Solde Pollen insuffisant pour ce modèle.",
        403: "Tier insuffisant pour ce modèle (essaie Flux).",
        429: "Trop de requêtes — réessaie dans un instant.",
        422: "Paramètres ou modèle non supportés.",
      };
      return {
        statusCode: res.status,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: map[res.status] || `Pollinations ${res.status}: ${detail}` }),
      };
    }

    const ct = res.headers.get("content-type") || "image/jpeg";
    const buf = Buffer.from(await res.arrayBuffer());
    return {
      statusCode: 200,
      headers: {
        "Content-Type": ct,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
      body: buf.toString("base64"),
      isBase64Encoded: true,
    };
  } catch (e) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: e.message }),
    };
  }
};
