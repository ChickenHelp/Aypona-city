// AyPermis — proxy Groq (Netlify Function v2)
// POST /.netlify/functions/ai
//   { "action": "explain",  "question": { q, a, correct, e } }
//   { "action": "generate", "theme": "signalisation", "label": "Signalisation" }
//
// Variable d'environnement requise :  GROQ_API_KEY
// (Netlify → Site settings → Environment variables)

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: CORS });

async function groq(messages, { jsonMode = false } = {}) {
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.6,
      max_tokens: 1200,
      messages,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response("", { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { error: "Méthode non autorisée" });
  if (!process.env.GROQ_API_KEY) return json(500, { error: "GROQ_API_KEY manquante" });

  let payload;
  try { payload = await req.json(); }
  catch { return json(400, { error: "JSON invalide" }); }

  const { action } = payload;

  try {
    /* ---- Explication d'une réponse ---- */
    if (action === "explain") {
      const { question } = payload;
      if (!question?.q) return json(400, { error: "question manquante" });
      const correct = question.correct.map((id) => `${id}) ${question.a[id]}`).join(" ; ");
      const text = await groq([
        { role: "system", content: "Tu es moniteur d'auto-école français, pédagogue et concis. Tu réponds en français, en un seul court paragraphe (3 à 4 phrases), sans titre ni liste, et tu donnes un repère mémo simple." },
        { role: "user", content: `Explique pourquoi cette réponse est correcte au Code de la route.\nQuestion : ${question.q}\nBonne(s) réponse(s) : ${correct}` },
      ]);
      return json(200, { text });
    }

    /* ---- Génération de questions ---- */
    if (action === "generate") {
      const { theme, label } = payload;
      if (!theme) return json(400, { error: "theme manquant" });
      const raw = await groq([
        { role: "system", content: "Tu génères des QCM de Code de la route français conformes à la réglementation en vigueur. Tu réponds STRICTEMENT en JSON valide, sans Markdown." },
        { role: "user", content: `Génère 6 questions sur le thème "${label || theme}". Renvoie un objet JSON de la forme {"questions":[{"q":"...","a":{"A":"...","B":"...","C":"...","D":"..."},"correct":["A"],"e":"explication courte"}]}. Certaines questions ont plusieurs bonnes réponses. Tout en français.` },
      ], { jsonMode: true });

      let parsed;
      try { parsed = JSON.parse(raw.replace(/```json|```/g, "").trim()); }
      catch { return json(502, { error: "Réponse IA illisible" }); }

      const arr = Array.isArray(parsed) ? parsed : parsed.questions || [];
      const questions = arr
        .filter((q) => q?.q && q.a && Array.isArray(q.correct))
        .map((q, i) => ({ id: `AI${Date.now()}_${i}`, theme, q: q.q, a: q.a, correct: q.correct, e: q.e || "" }));

      if (!questions.length) return json(502, { error: "Aucune question générée" });
      return json(200, { questions });
    }

    return json(400, { error: "action inconnue" });
  } catch (err) {
    return json(502, { error: "Service IA indisponible", detail: String(err.message || err) });
  }
};
