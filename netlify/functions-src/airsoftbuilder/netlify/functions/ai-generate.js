// Netlify Function: AI generation proxy.
// Reads OPENAI_API_KEY from environment.
// If the key is missing, returns 501 -> client falls back to mock data.
//
// Set the key in Netlify: Site settings -> Environment variables.
// Optional: OPENAI_MODEL (default: "gpt-4o-mini")

const SYSTEM_PROMPT = `You are TACTICAL-AI, an expert airsoft loadout advisor.
You respond with strict JSON only — no prose, no markdown, no code fences.
You give pragmatic, safety-aware advice. You never invent dangerous modifications.
Tone: terse, military operator vibe — but technically precise.`;

const SCHEMAS = {
  loadout: `Return JSON shaped exactly like:
{
  "callsign": "string (e.g. VIPER-CLOSE-3)",
  "summary": "1-2 sentence operator brief",
  "primary": { "type": "AEG|GBBR|BOLT-ACTION|GAS DMR|AEG LMG", "model": "string", "fps": "string e.g. '380 FPS / 0.20g'", "notes": "string" },
  "gear": { "vest": "string", "mask": "string", "head": "string", "boots": "string", "extras": ["string", ...] },
  "accessories": ["string", "string", ...],
  "allocation": [
    { "label": "Primary",     "amount": number, "ratio": number },
    { "label": "Gear",        "amount": number, "ratio": number },
    { "label": "Accessories", "amount": number, "ratio": number },
    { "label": "Secondary",   "amount": number, "ratio": number },
    { "label": "Consumables", "amount": number, "ratio": number }
  ],
  "budget": number,
  "playstyle": "string",
  "terrain": "string"
}
Allocation amounts MUST sum to the input budget. Ratios MUST sum to 1.0.`,

  upgrade: `Return JSON shaped exactly like:
{
  "replica": "string",
  "summary": "1-2 sentence upgrade strategy",
  "warning": "1 sentence safety / chrono note",
  "upgrades": [
    {
      "name": "string",
      "priority": "critical|high|medium|low",
      "desc": "1-2 sentence justification",
      "cost": "string price range like '$25-60'",
      "gains": { "range": 0-100, "accuracy": 0-100, "consistency": 0-100, "trigger": 0-100, "rof": 0-100, "reliability": 0-100 }
    }
  ]
}
Provide 4-6 upgrades sorted by priority. Only include relevant gain keys (skip ones that don't apply).`,

  tactics: `Return JSON shaped exactly like:
{
  "playstyle": "string",
  "terrain": "string",
  "callsign": "string",
  "motto": "short 1-line motto",
  "positioning": ["3-4 concrete tips, each 1 sentence"],
  "movement":    ["3-4 concrete tips, each 1 sentence"],
  "advice":      ["3-4 concrete tips, each 1 sentence"]
}`,
};

function buildUserPrompt(task, payload) {
  if (task === 'loadout') {
    return `Build a loadout. Inputs:
- Budget: $${payload.budget}
- Playstyle: ${payload.playstyle}
- Terrain: ${payload.terrain}
${payload.style ? `- Loadout style preset: ${payload.style}` : ''}

${SCHEMAS.loadout}`;
  }
  if (task === 'upgrade') {
    return `Recommend upgrades for this airsoft replica:
- Replica: ${payload.replica}
${payload.notes ? `- Notes: ${payload.notes}` : ''}

${SCHEMAS.upgrade}`;
  }
  if (task === 'tactics') {
    return `Provide tactical guidance for:
- Playstyle: ${payload.playstyle}
- Terrain: ${payload.terrain}

${SCHEMAS.tactics}`;
  }
  throw new Error('unknown task');
}

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'method not allowed' }) };
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    // Signal to client to use mock fallback. 501 = not implemented.
    return {
      statusCode: 501,
      body: JSON.stringify({ error: 'OPENAI_API_KEY not configured' }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: 'invalid json' }) };
  }

  const { task, payload } = body;
  if (!task || !payload) {
    return { statusCode: 400, body: JSON.stringify({ error: 'missing task or payload' }) };
  }

  let userPrompt;
  try {
    userPrompt = buildUserPrompt(task, payload);
  } catch (err) {
    return { statusCode: 400, body: JSON.stringify({ error: err.message }) };
  }

  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.6,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return {
        statusCode: 502,
        body: JSON.stringify({ error: 'openai error', detail: errText.slice(0, 400) }),
      };
    }

    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content;
    if (!raw) {
      return { statusCode: 502, body: JSON.stringify({ error: 'empty completion' }) };
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        statusCode: 502,
        body: JSON.stringify({ error: 'model returned non-JSON', raw: raw.slice(0, 400) }),
      };
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed),
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'fetch failed', detail: String(err).slice(0, 200) }),
    };
  }
};
