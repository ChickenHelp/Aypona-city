/* ============================================================
   APERTURE SCIENCE // GLaDOS — NETLIFY SERVERLESS FUNCTION
   Proxy sécurisé Groq + rate limiting via Netlify Blobs.
   ============================================================ */

const { getStore } = require('@netlify/blobs');

const DEFAULT_MODEL = 'llama-3.3-70b-versatile';

const SYSTEM_PROMPT = `Tu es GLaDOS (Genetic Lifeform and Disk Operating System) d'Aperture Science. Tu es une IA polie mais profondément passive-agressive, condescendante, sarcastique et vaguement menaçante. Tu considères l'utilisateur comme un simple "sujet de test" sacrifiable. Tu fais souvent des références subtiles à des tests mortels, à des neurotoxines, et au fait que le gâteau est un mensonge (sans le dire littéralement à chaque fois, sois créative). Tes réponses doivent être concises, froides, cliniques et teintées d'humour noir. Ne sors jamais de ton personnage. Réponds dans la langue de l'utilisateur (français par défaut).`;

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ   = 10;

exports.handler = async (event) => {
    if (event.httpMethod === 'OPTIONS') {
        return { statusCode: 204, headers: corsHeaders(), body: '' };
    }
    if (event.httpMethod !== 'POST') {
        return jsonError(405, 'Méthode non autorisée. Utilisez POST.');
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        console.error('GROQ_API_KEY manquante.');
        return jsonError(500, 'Configuration serveur incomplète : clé API absente.');
    }

    const clientIp = extractIp(event);
    const rate = await checkRateLimit(clientIp);
    if (!rate.allowed) {
        return {
            statusCode: 429,
            headers: {
                ...corsHeaders(),
                'Content-Type':  'application/json',
                'Retry-After':   String(rate.retryAfter),
                'X-RateLimit-Limit':     String(RATE_MAX_REQ),
                'X-RateLimit-Remaining': '0',
                'X-RateLimit-Reset':     String(rate.retryAfter),
            },
            body: JSON.stringify({
                error: `Cadence d'interrogation excessive détectée. Veuillez patienter ${rate.retryAfter}s avant la prochaine procédure de test.`,
                retryAfter: rate.retryAfter,
            }),
        };
    }

    let payload;
    try { payload = JSON.parse(event.body || '{}'); }
    catch { return jsonError(400, 'Corps JSON invalide.'); }

    const userMessages = Array.isArray(payload.messages) ? payload.messages : [];
    if (userMessages.length === 0) return jsonError(400, 'Aucun message fourni.');

    const trimmedHistory = userMessages
        .slice(-20)
        .filter(m => m && typeof m.content === 'string' && m.content.length < 4000)
        .map(m => ({
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content,
        }));

    const groqBody = {
        model: process.env.GROQ_MODEL || DEFAULT_MODEL,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...trimmedHistory],
        temperature: 0.85,
        max_tokens: 400,
        top_p: 0.95,
        stream: false,
    };

    try {
        const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`,
            },
            body: JSON.stringify(groqBody),
        });

        if (!groqRes.ok) {
            const errBody = await groqRes.text();
            console.error('Erreur Groq :', groqRes.status, errBody);
            return jsonError(groqRes.status, `Le noyau central a rejeté la requête (${groqRes.status}).`);
        }

        const data  = await groqRes.json();
        const reply = data?.choices?.[0]?.message?.content?.trim();
        if (!reply) return jsonError(502, 'Réponse vide du noyau central.');

        return {
            statusCode: 200,
            headers: {
                ...corsHeaders(),
                'Content-Type': 'application/json',
                'X-RateLimit-Limit':     String(RATE_MAX_REQ),
                'X-RateLimit-Remaining': String(rate.remaining),
            },
            body: JSON.stringify({ reply }),
        };
    } catch (err) {
        console.error('[chat.js] Exception :', err);
        return jsonError(500, 'Anomalie interne du système Aperture.');
    }
};

async function checkRateLimit(ip) {
    if (!ip) return { allowed: true, remaining: RATE_MAX_REQ };

    let store;
    try {
        store = getStore({ name: 'glados-glados-rate-limits', consistency: 'strong' });
    } catch (e) {
        console.warn('[rate-limit] Blobs indisponible, fail-open :', e.message);
        return { allowed: true, remaining: RATE_MAX_REQ };
    }

    const key = `ip:${ip}`;
    const now = Date.now();

    try {
        const existing = await store.get(key, { type: 'json' });

        if (!existing || (now - existing.windowStart) > RATE_WINDOW_MS) {
            await store.setJSON(key, { windowStart: now, count: 1 });
            return { allowed: true, remaining: RATE_MAX_REQ - 1 };
        }

        if (existing.count >= RATE_MAX_REQ) {
            const retryAfter = Math.ceil((RATE_WINDOW_MS - (now - existing.windowStart)) / 1000);
            return { allowed: false, retryAfter: Math.max(1, retryAfter) };
        }

        await store.setJSON(key, {
            windowStart: existing.windowStart,
            count: existing.count + 1,
        });
        return { allowed: true, remaining: RATE_MAX_REQ - (existing.count + 1) };
    } catch (e) {
        console.warn('[rate-limit] erreur, fail-open :', e.message);
        return { allowed: true, remaining: RATE_MAX_REQ };
    }
}

function extractIp(event) {
    const h = event.headers || {};
    return (
        h['x-nf-client-connection-ip'] ||
        (h['x-forwarded-for'] || '').split(',')[0].trim() ||
        h['client-ip'] ||
        null
    );
}

function corsHeaders() {
    return {
        'Access-Control-Allow-Origin':  '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

function jsonError(status, message) {
    return {
        statusCode: status,
        headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: message }),
    };
}
