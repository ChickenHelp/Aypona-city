// AyGps · Nativus — Nominatim geocoding proxy
// A server-side proxy lets us set the required User-Agent that Nominatim's
// usage policy mandates (browsers cannot set this header). It also centralises
// rate-limiting and makes swapping to a paid geocoder a one-file change.
//
// GET /.netlify/functions/geocode?q=...&limit=6&lat=..&lng=..
//
// NOTE: the public Nominatim instance allows ~1 req/s and forbids heavy use.
// The front-end debounces input (380 ms). For real traffic, self-host
// Nominatim or point UPSTREAM at a commercial geocoder.

const UPSTREAM = "https://nominatim.openstreetmap.org/search";
const UA = "AyGps/1.1 (Nativus studio; +https://aygps.netlify.app)";

function resp(status, body, cacheSec) {
  return {
    statusCode: status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": cacheSec ? `public, max-age=${cacheSec}` : "no-store",
    },
    body: JSON.stringify(body),
  };
}

exports.handler = async (event) => {
  const p = event.queryStringParameters || {};
  const q = (p.q || "").trim().slice(0, 200);
  if (!q) return resp(400, { error: "missing_query" });

  const limit = Math.min(Math.max(parseInt(p.limit, 10) || 6, 1), 10);

  let url =
    UPSTREAM +
    "?format=json&addressdetails=1&accept-language=fr&limit=" + limit +
    "&q=" + encodeURIComponent(q);

  const lat = parseFloat(p.lat), lng = parseFloat(p.lng);
  if (isFinite(lat) && isFinite(lng)) {
    // bias results around the user (viewbox = left,top,right,bottom)
    url += "&viewbox=" + (lng - 1) + "," + (lat + 1) + "," + (lng + 1) + "," + (lat - 1);
  }

  try {
    const r = await fetch(url, {
      headers: {
        "User-Agent": UA,            // required by Nominatim policy
        "Referer": "https://aygps.netlify.app",
        "Accept": "application/json",
        "Accept-Language": "fr",
      },
    });
    if (!r.ok) return resp(r.status, { error: "upstream_status_" + r.status });
    const data = await r.json();
    return resp(200, data, 300);
  } catch (e) {
    return resp(502, { error: "geocode_upstream_failed" });
  }
};
