// netlify/functions/score-guess.js
//
// Decodes the round token, computes the great-circle distance to the user's
// guess, and returns the score plus the revealed answer.

import { getCityById } from '../../data/cities.js';
import {
  verifyRoundToken,
  haversineKm,
  scoreFromDistance,
  verdictForDistance,
  jsonResponse,
} from './_shared.js';

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON' });
  }

  const { roundToken, guess } = body;
  if (!roundToken || !guess || typeof guess.lat !== 'number' || typeof guess.lng !== 'number') {
    return jsonResponse(400, { error: 'Missing roundToken or guess.' });
  }

  if (guess.lat < -90 || guess.lat > 90 || guess.lng < -180 || guess.lng > 180) {
    return jsonResponse(400, { error: 'Guess out of range.' });
  }

  const payload = verifyRoundToken(roundToken);
  if (!payload) {
    return jsonResponse(400, { error: 'Invalid or tampered round token.' });
  }

  const city = getCityById(payload.cityId);
  if (!city) {
    return jsonResponse(500, { error: 'City record missing.' });
  }

  const distanceKm = haversineKm(guess.lat, guess.lng, city.lat, city.lng);
  const score = scoreFromDistance(distanceKm);
  const verdict = verdictForDistance(distanceKm);

  return jsonResponse(200, {
    distanceKm: Math.round(distanceKm * 10) / 10,
    score,
    verdict,
    answer: {
      id: city.id,
      city: city.city,
      country: city.country,
      lat: city.lat,
      lng: city.lng,
    },
    guess,
  });
};
