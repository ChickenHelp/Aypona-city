// netlify/functions/carte.js
// Récupère la carte d'un restaurant d'Écully (recherche web temps réel) et
// rédige des descriptions de plats appétissantes en français (touche IA Groq).
// compound-mini = 1 recherche, ~3x plus rapide → reste dans le timeout Netlify.

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

const SYSTEM = `Tu es le rédacteur de cartes d'AyMenu (restaurants d'Écully, près de Lyon).
À partir d'une recherche web TEMPS RÉEL sur le restaurant demandé, tu reconstitues sa carte.
Si la carte réelle est trouvée : utilise les vrais plats et prix.
Si elle est partielle ou introuvable : compose une carte représentative et plausible du style du lieu, et signale-le.
Pour CHAQUE plat, écris une description courte, sensorielle et appétissante en français (12 à 25 mots), pas de superlatifs creux.
Tu réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, sans Markdown.
Format EXACT :
{
  "restaurant": "Nom du restaurant",
  "indicative": true,
  "categories": [
    {
      "nom": "Entrées",
      "plats": [
        { "nom": "Nom du plat", "prix": "14€", "description": "Description appétissante.", "veggie": false }
      ]
    }
  ]
}
Règles : "indicative" = true si la carte n'est pas issue de la source officielle, false sinon. 3 à 4 catégories (ex: Entrées, Plats, Desserts, parfois Menus). prix sous forme "24€" ou "" si inconnu. veggie = true si végétarien.`;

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
    'Cache-Control': 'public, max-age=3600',
  };

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Méthode non autorisée.' }) };
  }
  if (!process.env.GROQ_API_KEY) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Clé Groq absente côté serveur.' }) };
  }

  let nom = '';
  let adresse = '';
  try {
    const b = JSON.parse(event.body || '{}');
    nom = (b.nom || '').slice(0, 120);
    adresse = (b.adresse || '').slice(0, 160);
  } catch { /* ignore */ }

  if (!nom) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Nom du restaurant manquant.' }) };
  }

  const prompt = `Restaurant : "${nom}"${adresse ? `, ${adresse}` : ''}, à Écully (69130). ` +
    `Recherche sa carte/menu actuelle sur le web puis renvoie le JSON strict imposé, descriptions de plats incluses.`;

  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'groq/compound-mini',
        temperature: 0.5,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: prompt },
        ],
        compound_custom: {
          tools: { enabled_tools: ['web_search'] },
        },
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Carte indisponible.', detail }) };
    }

    const data = await res.json();
    const msg = data?.choices?.[0]?.message || {};
    const parsed = extractJson(msg.content);

    if (!parsed?.categories?.length) {
      return { statusCode: 200, headers, body: JSON.stringify({ restaurant: nom, categories: [], indicative: true, sources: [] }) };
    }

    const sources = (msg.executed_tools || [])
      .flatMap((t) => t?.search_results?.results || [])
      .map((r) => ({ titre: r.title, url: r.url }))
      .filter((s) => s.url)
      .slice(0, 5);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        restaurant: parsed.restaurant || nom,
        indicative: parsed.indicative !== false,
        categories: parsed.categories,
        sources,
      }),
    };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Erreur serveur.', detail: String(err) }) };
  }
}
