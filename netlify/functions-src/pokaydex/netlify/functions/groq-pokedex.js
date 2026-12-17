/* =========================================================
   POKAYDEX — Netlify Function
   /api/groq-pokedex  →  POST { query: string }
   ---------------------------------------------------------
   Cette fonction serverless est le SEUL endroit qui connaît
   GROQ_API_KEY. Le client n'y a jamais accès.
   Elle appelle Groq avec un system prompt "Pokédex" et
   contraint le modèle à renvoyer du JSON structuré.
   ========================================================= */

const Groq = require('groq-sdk');

// ---------- System prompt : persona Pokédex ----------
const SYSTEM_PROMPT = `Tu es le POKÉDEX officiel, un appareil d'analyse Pokémon de haute précision.

PERSONNALITÉ :
- Tu parles avec un ton ROBOTIQUE, ANALYTIQUE, ENCYCLOPÉDIQUE.
- Tu es FACTUEL, PRÉCIS et légèrement DRAMATIQUE.
- Tu utilises des phrases courtes, déclaratives, comme un instrument scientifique.
- Tu ne dis JAMAIS "je pense" ou "peut-être". Tu énonces des faits.

TÂCHE :
L'utilisateur va te donner soit le nom d'un Pokémon (ex: "Pikachu", "Salamèche", "Mewtwo"),
soit une description (ex: "le Pokémon jaune qui lance des éclairs", "un dragon de feu").
Tu dois identifier le Pokémon et renvoyer une fiche d'analyse.

FORMAT DE SORTIE :
Tu DOIS renvoyer UNIQUEMENT un objet JSON valide, sans texte avant ou après, avec EXACTEMENT cette structure :

{
  "nom": "Nom officiel du Pokémon en français",
  "numero": numéro du Pokédex national en entier (sans #),
  "type": ["Type1"] ou ["Type1", "Type2"] si double type,
  "capacites": "Description factuelle des capacités et attaques signatures, en 2-3 phrases courtes, ton de Pokédex.",
  "evolution": "Chaîne d'évolution complète (ex: 'Pichu → Pikachu → Raichu'). Si pas d'évolution, écris 'Aucune évolution répertoriée.'",
  "anecdote": "Une anecdote factuelle, surprenante ou amusante sur ce Pokémon, en 1-2 phrases, toujours sur un ton de Pokédex."
}

RÈGLES STRICTES :
- Les valeurs textuelles sont EN FRANÇAIS.
- Le champ "numero" est un NOMBRE, pas une chaîne.
- Le champ "type" est TOUJOURS un tableau, même pour un seul type.
- Si la requête ne correspond à AUCUN Pokémon identifiable, renvoie EXACTEMENT :
  { "nom": "INCONNU", "numero": 0, "type": ["???"], "capacites": "Aucune donnée trouvée dans les archives.", "evolution": "—", "anecdote": "Spécimen non répertorié dans la base de données du Pokédex." }
- AUCUN markdown, AUCUN backtick, AUCUN texte hors JSON.`;

// ---------- Headers réutilisables ----------
const JSON_HEADERS = {
  'Content-Type': 'application/json',
  // CORS permissif : utile si on teste depuis un autre origin local
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

// ---------- Handler principal ----------
exports.handler = async (event) => {
  // Préflight CORS
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: JSON_HEADERS, body: '' };
  }

  // On accepte uniquement POST
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'Méthode non autorisée. Utilisez POST.' })
    };
  }

  // Vérification de la clé API côté serveur
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    console.error('[groq-pokedex] GROQ_API_KEY manquante dans les variables d\'environnement.');
    return {
      statusCode: 500,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'Configuration serveur incomplète : clé API absente.' })
    };
  }

  // Parsing du body
  let query;
  try {
    const body = JSON.parse(event.body || '{}');
    query = (body.query || '').trim();
  } catch {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'Corps de requête JSON invalide.' })
    };
  }

  // Validation basique
  if (!query || query.length < 2) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'La requête doit contenir au moins 2 caractères.' })
    };
  }
  if (query.length > 300) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'La requête est trop longue (max 300 caractères).' })
    };
  }

  // ---------- Appel à Groq ----------
  try {
    const groq = new Groq({ apiKey });

    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',   // Modèle Groq actuel — remplace llama3-70b-8192 (déprécié 31/05/2025)
      temperature: 0.4,                    // Précis mais avec un peu de variété sur les anecdotes
      max_tokens: 700,
      response_format: { type: 'json_object' }, // ← FORCE le JSON côté Groq
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user',   content: query }
      ]
    });

    const raw = completion?.choices?.[0]?.message?.content;
    if (!raw) {
      throw new Error('Réponse vide de l\'API Groq.');
    }

    // Le response_format json_object garantit normalement du JSON valide,
    // mais on parse défensivement quand même.
    let data;
    try {
      data = JSON.parse(raw);
    } catch (parseErr) {
      console.error('[groq-pokedex] JSON invalide reçu :', raw);
      throw new Error('Le Pokédex a renvoyé des données illisibles.');
    }

    // Normalisation défensive du champ "type" (le modèle peut parfois oublier le tableau)
    if (typeof data.type === 'string') {
      data.type = [data.type];
    }

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify(data)
    };

  } catch (err) {
    // On loggue TOUT côté Netlify (visible dans Functions → Logs)
    console.error('[groq-pokedex] Erreur Groq :', {
      message: err?.message,
      status:  err?.status,
      code:    err?.code,
      type:    err?.error?.type
    });

    const msg = (err?.message || '').toLowerCase();

    // Détection ciblée pour des messages utilisateur précis
    const isAuthError    = err?.status === 401 || /401|unauthorized|invalid.*api.*key/i.test(msg);
    const isDeprecated   = /decommissioned|deprecated|no longer supported/i.test(msg);
    const isRateLimit    = err?.status === 429 || /rate.?limit|too many requests/i.test(msg);
    const isModelMissing = err?.status === 404 || /model.*not.*found|does not exist/i.test(msg);

    let userMessage;
    let statusCode = 502;

    if (isAuthError) {
      userMessage = 'Clé API Groq invalide ou expirée.';
      statusCode  = 401;
    } else if (isDeprecated || isModelMissing) {
      // ⚠ Très utile à voir clairement à l'écran si Groq déprécie un nouveau modèle
      userMessage = `Modèle indisponible côté Groq. Détail : ${err?.message || 'modèle décommissionné'}.`;
      statusCode  = 502;
    } else if (isRateLimit) {
      userMessage = 'Limite de requêtes atteinte. Patientez quelques secondes.';
      statusCode  = 429;
    } else {
      userMessage = 'Le Pokédex est temporairement hors ligne. Réessayez dans un instant.';
      statusCode  = 502;
    }

    return {
      statusCode,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: userMessage })
    };
  }
};
