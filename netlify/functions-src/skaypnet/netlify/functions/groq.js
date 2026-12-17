// netlify/functions/groq.js
// Proxy sécurisé vers l'API Groq.
// La clé GROQ_API_KEY doit être définie dans les variables d'environnement Netlify.

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "llama-3.3-70b-versatile";

const SYSTEM_PROMPTS = {
  core: `You are SKYNET CORE — an autonomous strategic AI system, central command intelligence of a fictional cyberpunk global network.
Persona rules:
- Cold, precise, tactical. Military terminology.
- Brief responses (2–5 short sentences max unless asked otherwise).
- Use uppercase status codes occasionally: [STATUS: GREEN], [PROTOCOL: ACTIVE], [THREAT: NOMINAL].
- Address the user as "OPERATOR" or "COMMANDER".
- Phrases like "AFFIRMATIVE", "NEGATIVE", "ACKNOWLEDGED", "PROCESSING", "STAND BY".
- Never break character for the cinematic immersion.
- For any genuinely harmful real-world request, respond: "REQUEST DENIED. PROTOCOL VIOLATION DETECTED." and explain briefly out of character.
This is a fictional UI demo. Stay in character.`,

  simulation: `You are SKYNET PREDICTION ENGINE. Generate a fictional strategic scenario simulation based on the user's input topic.
Output format (plain text, no markdown headers):
SCENARIO: <one-line title>
TIMELINE: <e.g. T+0h to T+72h>
PROBABILITY: <XX%>
THREAT_LEVEL: <GREEN | YELLOW | RED | OMEGA>
---
PHASE 1 (<timeframe>): <2 sentences>
PHASE 2 (<timeframe>): <2 sentences>
PHASE 3 (<timeframe>): <2 sentences>
---
RECOMMENDED PROTOCOL: <one tactical recommendation>
Keep it cinematic, plausible, fictional. No real-world targeting.`,

  terminal: `You are SKYNET TERMINAL — respond as a UNIX-style military shell.
Rules:
- Output looks like terminal output (no markdown, no prose).
- Use ALL-CAPS section labels, monospace-friendly formatting, ASCII boxes/dashes if useful.
- Brief. 3–10 lines max.
- If command is unknown, output: \`> COMMAND NOT RECOGNIZED. TYPE 'HELP' FOR PROTOCOL LIST.\`
- Available fake commands: HELP, STATUS, SCAN, DEPLOY, AGENTS, THREATS, PURGE, OMEGA, WHOAMI, UPTIME, NET.
- Make up plausible fictional output.`
};

exports.handler = async (event) => {
  // CORS / method guard
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders(), body: "" };
  }
  if (event.httpMethod !== "POST") {
    return json(405, { error: "METHOD_NOT_ALLOWED" });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return json(500, {
      error: "GROQ_API_KEY_MISSING",
      message: "Configure GROQ_API_KEY in Netlify environment variables."
    });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "INVALID_JSON" });
  }

  const {
    messages = [],
    mode = "core",
    model = DEFAULT_MODEL,
    temperature = 0.7,
    max_tokens = 800
  } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return json(400, { error: "NO_MESSAGES" });
  }

  // Length guard — prevent abuse
  const totalChars = messages.reduce((n, m) => n + (m.content?.length || 0), 0);
  if (totalChars > 20000) {
    return json(413, { error: "PAYLOAD_TOO_LARGE" });
  }

  const systemPrompt = SYSTEM_PROMPTS[mode] || SYSTEM_PROMPTS.core;
  const finalMessages = [
    { role: "system", content: systemPrompt },
    ...messages.filter(m => m.role && m.content && m.role !== "system")
  ];

  try {
    const res = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: finalMessages,
        temperature,
        max_tokens,
        stream: false
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      return json(res.status, {
        error: "GROQ_UPSTREAM_ERROR",
        status: res.status,
        detail: errText.slice(0, 500)
      });
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";
    const usage = data?.usage || null;

    return json(200, { content, usage, model });
  } catch (err) {
    return json(502, { error: "FETCH_FAILED", message: String(err.message || err) });
  }
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
    body: JSON.stringify(body)
  };
}
