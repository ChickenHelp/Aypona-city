// netlify/functions/new-round.js
//
// Starts a new game round. The serverless function keeps the answer hidden
// behind a signed token so that the browser never receives the city name or
// coordinates until the guess has been scored.
//
// If UNSPLASH_ACCESS_KEY is set in Netlify env vars, photos are fetched live
// from Unsplash. Otherwise the curated fallback URL from the dataset is used.

import { CITIES, pickRandomCities } from '../../data/cities.js';
import { signRoundToken, jsonResponse } from './_shared.js';

const UNSPLASH_ACCESS_KEY = process.env.UNSPLASH_ACCESS_KEY;

async function fetchUnsplashPhoto(query) {
  if (!UNSPLASH_ACCESS_KEY) return null;
  const url = `https://api.unsplash.com/photos/random?query=${encodeURIComponent(
    query
  )}&orientation=landscape&content_filter=high`;
  try {
    const res = await fetch(url, {
      headers: {
        'Accept-Version': 'v1',
        Authorization: `Client-ID ${UNSPLASH_ACCESS_KEY}`,
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.urls?.regular) return null;
    return {
      url: `${data.urls.raw}&w=1400&q=80&auto=format&fit=crop`,
      photographer: data.user?.name ?? 'Unknown',
      photographerUrl: data.user?.links?.html ?? null,
      unsplashUrl: data.links?.html ?? null,
    };
  } catch (err) {
    console.warn('Unsplash fetch failed:', err);
    return null;
  }
}

export const handler = async (event) => {
  // Optional: client passes recently used city ids to avoid repeats.
  let exclude = [];
  try {
    const params = new URLSearchParams(event.rawQuery || '');
    const ex = params.get('exclude');
    if (ex) exclude = ex.split(',').filter(Boolean);
  } catch {
    /* ignore */
  }

  const [city] = pickRandomCities(1, exclude);
  if (!city) {
    return jsonResponse(500, { error: 'No cities available.' });
  }

  // Try to fetch a fresh Unsplash photo, fall back to the curated URL.
  const fresh = await fetchUnsplashPhoto(city.query);
  const photo = fresh ?? {
    url: city.fallback,
    photographer: 'Unsplash contributor',
    photographerUrl: 'https://unsplash.com',
    unsplashUrl: 'https://unsplash.com',
  };

  const issuedAt = Date.now();
  const roundToken = signRoundToken({
    cityId: city.id,
    lat: city.lat,
    lng: city.lng,
    iat: issuedAt,
  });

  return jsonResponse(200, {
    roundToken,
    photo,
    totalCities: CITIES.length,
    issuedAt,
  });
};
