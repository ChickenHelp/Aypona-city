// netlify/functions/auth-logout.js
// POST /api/auth-logout
// Supprime le cookie de session.

import { clearSessionCookie } from './_lib/session.js'

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Méthode non autorisée' }
  }

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': clearSessionCookie(),
    },
    body: JSON.stringify({ ok: true }),
  }
}
