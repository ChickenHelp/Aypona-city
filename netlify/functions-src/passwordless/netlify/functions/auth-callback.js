// netlify/functions/auth-callback.js
// GET /api/auth-callback?token=xxx  (Stytch redirige ici)
// Authentifie le token, crée un cookie de session et redirige vers /dashboard.

import { getStytchClient } from './_lib/stytch.js'
import { createSession } from './_lib/session.js'

export const handler = async (event) => {
  const token = event.queryStringParameters?.token
  const tokenType = event.queryStringParameters?.stytch_token_type

  if (!token) {
    return redirect('/?error=missing_token')
  }

  // Stytch envoie aussi `stytch_token_type=magic_links` ; on l'ignore mais on
  // pourrait l'utiliser pour brancher d'autres flows (oauth, sms, etc.)

  try {
    const stytch = getStytchClient()
    const res = await stytch.magicLinks.authenticate({
      token,
      session_duration_minutes: 60 * 24 * 7, // 7 jours côté Stytch
    })

    const userId = res.user_id || res.user?.user_id
    const email =
      res.user?.emails?.[0]?.email ||
      res.user?.emails?.find(e => e.verified)?.email ||
      ''

    if (!userId) {
      return redirect('/?error=auth_failed')
    }

    const { cookie } = createSession({ userId, email })

    return {
      statusCode: 302,
      headers: {
        Location: '/dashboard',
        'Set-Cookie': cookie,
        'Cache-Control': 'no-store',
      },
      body: '',
    }
  } catch (err) {
    console.error('[auth-callback] échec authentification:', err)
    return redirect('/?error=invalid_or_expired')
  }
}

function redirect(to) {
  return {
    statusCode: 302,
    headers: { Location: to, 'Cache-Control': 'no-store' },
    body: '',
  }
}
