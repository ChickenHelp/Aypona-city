// netlify/functions/bandcamp-resolve.js
//
// Scrapes a Bandcamp track/album page and returns the streamable mp3 URL
// plus the cover art URL. No official API exists — we read the `data-tralbum`
// attribute Bandcamp embeds on every page.
//
// Stream URLs are time-signed and expire after a few hours, so the client is
// expected to refetch periodically. Edge-cached 30 min on Netlify, 5 min in
// the browser, with stale-while-revalidate.
//
// Usage: /api/bandcamp-resolve?url=https%3A%2F%2Fartist.bandcamp.com%2Ftrack%2Ffoo

const ART_SIZE = 5; // bcbits image size codes: 5 = 700x700, 0 = 1200, 2 = 350

// Decode the HTML entities Bandcamp uses to embed JSON inside an HTML attr.
const decodeEntities = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const BANDCAMP_HOST_RE = /^https?:\/\/[^/]+\.bandcamp\.com\//;

export default async (request) => {
  const url = new URL(request.url);
  const target = url.searchParams.get("url");

  if (!target || !BANDCAMP_HOST_RE.test(target)) {
    return json({ error: "Missing or invalid 'url' query param. Must be a bandcamp.com URL." }, 400);
  }

  try {
    const res = await fetch(target, {
      headers: {
        // A real browser UA avoids Bandcamp's anti-bot page.
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
    });

    if (!res.ok) {
      return json({ error: `Bandcamp returned ${res.status}` }, 502);
    }

    const html = await res.text();

    // The JSON is embedded as: <script ... data-tralbum="... escaped JSON ...">
    const match = html.match(/<script[^>]*\bdata-tralbum="([^"]+)"/);
    if (!match) {
      return json({ error: "Could not locate data-tralbum block in page HTML" }, 500);
    }

    let data;
    try {
      data = JSON.parse(decodeEntities(match[1]));
    } catch (e) {
      return json({ error: "Failed to parse tralbum JSON: " + e.message }, 500);
    }

    const track = data.trackinfo?.[0];
    const audioUrl = track?.file?.["mp3-128"];
    const artId = data.art_id ?? data.current?.art_id;
    const coverUrl = artId
      ? `https://f4.bcbits.com/img/a${artId}_${ART_SIZE}.jpg`
      : null;

    if (!audioUrl) {
      return json({ error: "No streamable mp3-128 URL found. The track may be purchase-only or private." }, 404);
    }

    return json(
      {
        title: data.current?.title ?? track?.title ?? null,
        artist: data.artist ?? null,
        album: data.current?.album_title ?? null,
        duration: track?.duration ?? null,
        audioUrl,
        coverUrl,
        bandcampUrl: target,
        resolvedAt: new Date().toISOString(),
      },
      200,
      {
        // Edge-cache 30 min, browser 5 min, stale-while-revalidate 10 min.
        "Cache-Control": "public, s-maxage=1800, max-age=300, stale-while-revalidate=600",
      }
    );
  } catch (err) {
    return json({ error: err.message || String(err) }, 500);
  }
};

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      ...extraHeaders,
    },
  });
}

// Netlify Functions v2 routing — no redirect needed in netlify.toml.
export const config = {
  path: "/api/bandcamp-resolve",
};
