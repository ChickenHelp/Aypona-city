// netlify/functions/_lib/stytch.js
import * as stytch from 'stytch'

let _client = null

export function getStytchClient() {
  if (_client) return _client

  const projectId = process.env.STYTCH_PROJECT_ID
  const secret = process.env.STYTCH_SECRET
  const env = (process.env.STYTCH_PROJECT_ENV || 'test').toLowerCase()

  if (!projectId || !secret) {
    throw new Error('STYTCH_PROJECT_ID et STYTCH_SECRET requis')
  }

  _client = new stytch.Client({
    project_id: projectId,
    secret,
    env: env === 'live' ? stytch.envs.live : stytch.envs.test,
  })

  return _client
}
