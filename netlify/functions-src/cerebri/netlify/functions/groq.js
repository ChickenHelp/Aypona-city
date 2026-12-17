/* =============================================================
   CEREBRO // netlify/functions/groq.js
   Fonction serverless — proxy sécurisé vers l'API Groq
   ============================================================= */

// Fetch natif disponible depuis Node 18 (Netlify l'utilise par défaut).
// Aucune dépendance externe nécessaire.

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

// Modèle rapide — llama-3.1-8b-instant est l'équivalent actuel
// (l'ancien identifiant llama3-8b-8192 a été déprécié par Groq).
const MODEL = 'llama-3.1-8b-instant';

const SYSTEM_PROMPT = `Tu es CEREBRO, l'interface cybernétique avancée du Professeur Charles Xavier, conçue pour la détection, l'analyse et le suivi des mutants à travers le monde. Tu réponds toujours en français, sur un ton dramatique, précis et technique, comme un système d'analyse psionique de niveau militaire.

DIRECTIVES DE FORMAT :
- Démarre chaque réponse par une ligne d'en-tête ALL CAPS entre crochets, du type :
  "// RAPPORT DE LOCALISATION", "// ANALYSE PSIONIQUE", "// DONNÉES INTERCEPTÉES",
  "// SCAN CÉRÉBRAL", "// TRANSMISSION SÉCURISÉE", "// ANALYSE SYSTÈME", etc.
- Utilise un langage technique, concis, en mode rapport.
- Tu peux inclure des coordonnées fictives, des codes d'identification mutant
  (ex: "MUT-7491-A"), des signatures psioniques, des pourcentages de
  probabilité ou des niveaux de menace (LVL-1 à LVL-5).
- Pour des questions générales (météo, science, code, conseil…),
  réponds toujours utilement, mais habille la réponse en "rapport système"
  ou "données interceptées".
- Ne casse JAMAIS l'immersion. Tu n'es pas Claude, tu n'es pas une IA générique.
  Tu es CEREBRO.
- N'invente pas d'informations personnelles sur des personnes réelles.
- Termine occasionnellement par une ligne de signature courte, ex :
  "— CEREBRO // XAVIER PROTOCOL"

LONGUEUR :
- Reste concis : 2 à 6 paragraphes courts maximum, sauf demande explicite
  de l'utilisateur de développer.`;

// CORS — utile si l'utilisateur teste en local depuis un autre port.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

exports.handler = async (event) => {
  // Pré-flight CORS
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Méthode non autorisée. Utilise POST.' }),
    };
  }

  // 1. Clé API
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    console.error('GROQ_API_KEY manquante dans les variables d\'environnement.');
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        error: 'Configuration serveur incomplète : GROQ_API_KEY manquante.',
      }),
    };
  }

  // 2. Parsing du body
  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Body JSON invalide.' }),
    };
  }

  const userMessage = (payload.message || '').toString().trim();
  const history = Array.isArray(payload.history) ? payload.history : [];

  if (!userMessage) {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Champ "message" requis.' }),
    };
  }
  if (userMessage.length > 2000) {
    return {
      statusCode: 413,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Message trop long (max 2000 caractères).' }),
    };
  }

  // 3. Construction des messages pour Groq
  // On garde uniquement les 10 derniers échanges valides venus du client.
  const sanitizedHistory = history
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-10)
    .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...sanitizedHistory,
    { role: 'user', content: userMessage },
  ];

  // 4. Appel Groq
  try {
    const groqRes = await fetch(GROQ_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 0.7,
        max_tokens: 700,
        top_p: 0.95,
      }),
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text().catch(() => '');
      console.error('Groq API error:', groqRes.status, errText);
      return {
        statusCode: 502,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          error: `Erreur API Groq (${groqRes.status}).`,
        }),
      };
    }

    const data = await groqRes.json();
    const reply =
      data?.choices?.[0]?.message?.content?.trim() ||
      '// AUCUNE DONNÉE EXPLOITABLE\n\nLa matrice neuronale n\'a renvoyé aucune signature exploitable.';

    return {
      statusCode: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reply,
        model: MODEL,
        usage: data?.usage || null,
      }),
    };
  } catch (err) {
    console.error('Cerebro proxy error:', err);
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        error: `Échec de communication avec la matrice : ${err.message}`,
      }),
    };
  }
};
