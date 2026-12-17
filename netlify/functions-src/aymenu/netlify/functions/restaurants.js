// netlify/functions/restaurants.js
// Annuaire des restaurants d'Écully via recherche web temps réel (groq/compound).
// Renvoie une liste structurée en JSON. Pas de scraping maison : Groq + Tavily font la recherche.

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

const SYSTEM = `Tu es l'index gastronomique d'AyMenu, spécialisé sur Écully (69130, métropole de Lyon).
À partir d'une recherche web TEMPS RÉEL, tu dresses la liste des restaurants réellement ouverts à Écully.
Tu réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, sans balise Markdown.
Format EXACT :
{
  "restaurants": [
    {
      "id": "slug-minuscule-sans-accents",
      "nom": "Nom exact du restaurant",
      "cuisine": "Catégorie courte (ex: Gastronomique, Bistrot lyonnais, Italien, Japonais, Brasserie)",
      "adresse": "Adresse à Écully si trouvée, sinon \"Écully\"",
      "gammePrix": "€, €€, €€€ ou €€€€",
      "note": 4.3,
      "resume": "Une phrase courte et concrète sur l'esprit du lieu (max 18 mots)."
    }
  ]
}
Règles : 6 à 10 restaurants maximum, les plus pertinents et actifs. note = nombre entre 1 et 5 (0 si inconnue). Pas d'invention d'adresse précise si non trouvée.`;

function buildPrompt(query) {
  const focus = query && query.trim()
    ? `Filtre/priorise selon cette demande de l'utilisateur : "${query.trim()}".`
    : `Donne un panorama représentatif (gastronomique, bistrots lyonnais, cuisines du monde, brasseries).`;
  return `Recherche les restaurants à Écully (69130, près de Lyon). ${focus} Réponds en JSON strict selon le format imposé.`;
}

function extractJson(text) {
  if (!text) return null;
  let t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(t.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function handler(event) {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'public, max-age=900', // cache 15 min côté CDN
  };

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Méthode non autorisée.' }) };
  }
  if (!process.env.GROQ_API_KEY) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Clé Groq absente côté serveur.' }) };
  }

  let query = '';
  try {
    query = (JSON.parse(event.body || '{}').query || '').slice(0, 200);
  } catch { /* query vide */ }

  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'groq/compound',
        temperature: 0.3,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: buildPrompt(query) },
        ],
        compound_custom: {
          tools: { enabled_tools: ['web_search'] },
        },
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Recherche indisponible.', detail }) };
    }

    const data = await res.json();
    const msg = data?.choices?.[0]?.message || {};
    const parsed = extractJson(msg.content);

    if (!parsed?.restaurants?.length) {
      return { statusCode: 200, headers, body: JSON.stringify({ restaurants: [], sources: [] }) };
    }

    // Citations renvoyées par compound (si présentes)
    const sources = (msg.executed_tools || [])
      .flatMap((t) => t?.search_results?.results || [])
      .map((r) => ({ titre: r.title, url: r.url }))
      .filter((s) => s.url)
      .slice(0, 8);

    return { statusCode: 200, headers, body: JSON.stringify({ restaurants: parsed.restaurants, sources }) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Erreur serveur.', detail: String(err) }) };
  }
}
