// netlify/functions/auth-session.js
// GET /api/auth-session
// Renvoie la session courante de l'utilisateur (ou 401).

import { readSession } from './_lib/session.js'

export const handler = async (event) => {
  const session = readSession(event.headers.cookie || event.headers.Cookie)

  if (!session) {
    return {
      statusCode: 401,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authenticated: false }),
    }
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      authenticated: true,
      user: {
        id: session.userId,
        email: session.email,
      },
      exp: session.exp,
    }),
  }
}
