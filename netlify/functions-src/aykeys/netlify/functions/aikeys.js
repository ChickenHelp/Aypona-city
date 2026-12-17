// netlify/functions/aikeys.js
// Copilote musical AyKeys — Groq llama-3.3-70b-versatile
// Renvoie une progression d'accords + une mélodie en JSON strict.

const NOTE_HINT = `Notation des notes en anglais avec octave (ex: "C4","E4","G4","A#3","Bb4"). Octave centrale = 4.`;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const KEY = process.env.GROQ_API_KEY;
  if (!KEY) {
    return json(500, { error: "GROQ_API_KEY manquante" });
  }

  let body = {};
  try { body = JSON.parse(event.body || "{}"); } catch { /* ignore */ }
  const mood = (body.mood || "").toString().slice(0, 200);
  const key = (body.key || "Do").toString();
  const scale = (body.scale || "Majeure").toString();

  const system =
    `Tu es un compositeur assistant. Tu génères des progressions d'accords et des mélodies courtes, ` +
    `cohérentes harmoniquement, exploitables en temps réel dans un synthé web. ` +
    `Réponds UNIQUEMENT par un objet JSON valide, sans texte ni Markdown. ${NOTE_HINT}`;

  const user =
    `Tonalité: ${key} ${scale}. Ambiance recherchée: "${mood || "libre"}".\n` +
    `Donne une progression de 4 accords diatoniques (parfois un emprunt si l'ambiance le justifie) ` +
    `et une mélodie de 8 à 12 notes qui fonctionne par-dessus.\n` +
    `Format JSON STRICT:\n` +
    `{"chords":[{"name":"Cmaj","roman":"I","notes":["C4","E4","G4"]}, ...4],` +
    `"melody":[{"note":"E4","dur":0.3}, ...]}`;

  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${KEY}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        temperature: 0.8,
        max_tokens: 700,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });

    if (!r.ok) {
      const t = await r.text();
      return json(502, { error: "Groq error", detail: t.slice(0, 300) });
    }

    const data = await r.json();
    const raw = data?.choices?.[0]?.message?.content || "{}";
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      parsed = m ? JSON.parse(m[0]) : {};
    }
    return json(200, parsed);
  } catch (e) {
    return json(500, { error: "Exception", detail: String(e).slice(0, 200) });
  }
};

function json(statusCode, obj) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
    body: JSON.stringify(obj),
  };
}
