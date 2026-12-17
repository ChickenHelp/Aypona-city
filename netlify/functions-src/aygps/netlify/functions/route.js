// AyGps · Nativus — OSRM routing proxy
// Hides the upstream router and lets you swap providers (self-hosted OSRM,
// Mapbox, GraphHopper, ...) without touching the front-end.
//
// GET /.netlify/functions/route?coords=lng,lat;lng,lat
//
// Node 18+ on Netlify provides a global fetch().

const UPSTREAM = "https://router.project-osrm.org/route/v1/driving/";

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
  const coords = (event.queryStringParameters && event.queryStringParameters.coords) || "";

  // Validate: "lng,lat;lng,lat" — digits, dot, minus, comma, semicolon only (anti-SSRF).
  if (!coords || !/^[-0-9.,;]+$/.test(coords) || coords.indexOf(";") < 0) {
    return resp(400, { error: "invalid_coords" });
  }

  const url =
    UPSTREAM + coords +
    "?overview=full&geometries=geojson&steps=true&annotations=false";

  try {
    const r = await fetch(url, { headers: { Accept: "application/json" } });
    if (!r.ok) return resp(r.status, { error: "upstream_status_" + r.status });
    const data = await r.json();
    // routes cached briefly — same A→B request stays warm without hammering OSRM
    return resp(200, data, 60);
  } catch (e) {
    return resp(502, { error: "routing_upstream_failed" });
  }
};
