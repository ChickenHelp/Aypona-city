// netlify/functions/auth-send.js
// POST /api/auth-send  { email }
// Demande à Stytch d'envoyer un magic link à l'utilisateur.

import { getStytchClient } from './_lib/stytch.js'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const json = (status, body) => ({
  statusCode: status,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Méthode non autorisée' })
  }

  let payload
  try {
    payload = JSON.parse(event.body || '{}')
  } catch {
    return json(400, { error: 'JSON invalide' })
  }

  const email = String(payload.email || '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) {
    return json(400, { error: 'Email invalide' })
  }

  const publicUrl = process.env.PUBLIC_URL || ''
  if (!publicUrl) {
    return json(500, { error: 'PUBLIC_URL non configuré' })
  }

  try {
    const stytch = getStytchClient()
    await stytch.magicLinks.email.loginOrCreate({
      email,
      login_magic_link_url: `${publicUrl}/auth/callback`,
      signup_magic_link_url: `${publicUrl}/auth/callback`,
      login_expiration_minutes: 15,
      signup_expiration_minutes: 15,
    })

    return json(200, { ok: true, message: 'Magic link envoyé' })
  } catch (err) {
    console.error('[auth-send] erreur Stytch:', err)
    // On reste volontairement vague pour ne pas leaker d'info user-enum
    return json(200, { ok: true, message: 'Magic link envoyé' })
  }
}
