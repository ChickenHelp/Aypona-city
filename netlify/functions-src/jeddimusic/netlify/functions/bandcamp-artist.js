// netlify/functions/bandcamp-artist.js
//
// Scrapes a Bandcamp artist page and returns the FULL discography.
//
// Bandcamp's homepage HTML only renders the first ~16 release tiles, but the
// full list is embedded in a JSON blob on the same page. We try three
// progressively richer sources and merge whatever we can find:
//
//   1. <ol id="music-grid" data-client-items="[...]">
//      A JSON array of every release (id, page_url, title, art_id, ...).
//      This is what Bandcamp uses client-side to lazy-render the rest of
//      the grid as the user scrolls.
//
//   2. <div id="pagedata" data-blob="{...}">
//      A larger JSON blob with deeper metadata. We pluck `discography_data`
//      or `discography.results` out of it.
//
//   3. Fallback: parse <li class="music-grid-item"> tiles in the rendered
//      HTML. Capped at ~16 items but always works.
//
// Covers come from f4.bcbits.com (stable URLs, safe to cache 24h at the edge).

const BANDCAMP_HOST_RE = /^https?:\/\/[^/]+\.bandcamp\.com\/?/;
const PLACEHOLDER_RE = /\/img\/0\.gif$/;
const ART_SIZE = 5; // 700x700

const decodeEntities = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

export default async (request) => {
  const url = new URL(request.url);
  const target = url.searchParams.get("url");

  if (!target || !BANDCAMP_HOST_RE.test(target)) {
    return json({ error: "Missing or invalid 'url' query param. Must be a bandcamp.com URL." }, 400);
  }

  const base = target.replace(/\/+$/, "");
  const musicUrl = /\/(music|album|track)(\/|$)/.test(base) ? base : `${base}/music`;
  const baseOrigin = new URL(target).origin;
  const slug = new URL(target).hostname.split(".")[0];

  try {
    const res = await fetch(musicUrl, {
      headers: {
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

    const artistName =
      html.match(/<meta[^>]+property="og:site_name"[^>]+content="([^"]+)"/)?.[1] ||
      html.match(/<title>[^|]*\|\s*([^<]+)<\/title>/)?.[1]?.trim() ||
      slug;

    const bandImageUrl =
      html.match(/<div class="bio-pic">[\s\S]*?<img[^>]+src="([^"]+)"/)?.[1] || null;

    const releases = [];
    const seenIds = new Set();

    // ----- Source 1: data-client-items -----
    const clientItems = parseClientItems(html);
    for (const it of clientItems) {
      const rel = normalizeRelease(it, baseOrigin, slug);
      if (rel && !seenIds.has(rel.id)) {
        seenIds.add(rel.id);
        releases.push(rel);
      }
    }

    // ----- Source 2: data-blob on <div id="pagedata"> -----
    if (releases.length === 0) {
      const pagedata = parsePageData(html);
      const list =
        pagedata?.discography_data?.results ??
        pagedata?.discography?.results ??
        pagedata?.dig_deeper?.results ??
        [];
      for (const it of list) {
        const rel = normalizeRelease(it, baseOrigin, slug);
        if (rel && !seenIds.has(rel.id)) {
          seenIds.add(rel.id);
          releases.push(rel);
        }
      }
    }

    // ----- Source 3: rendered <li class="music-grid-item"> tiles -----
    if (releases.length === 0) {
      const itemRe = /<li[^>]+class="music-grid-item[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
      let m;
      while ((m = itemRe.exec(html)) !== null) {
        const inner = m[1];
        const href = inner.match(/<a[^>]+href="([^"]+)"/)?.[1];
        let cover =
          inner.match(/<img[^>]+data-original="([^"]+)"/)?.[1] ||
          inner.match(/<img[^>]+src="([^"]+)"/)?.[1];
        const rawTitle =
          inner.match(/<p[^>]*class="[^"]*title[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1] || "";
        if (!href || !rawTitle) continue;
        const title = rawTitle.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().split("\n")[0].trim();
        if (!title) continue;
        if (cover && PLACEHOLDER_RE.test(cover)) cover = null;
        if (cover) cover = cover.replace(/_\d+\.jpg$/i, `_${ART_SIZE}.jpg`);
        const absoluteUrl = href.startsWith("http") ? href : `${baseOrigin}${href}`;
        const type = /\/track\//.test(href) ? "track" : /\/album\//.test(href) ? "album" : "other";
        const path = href.replace(/^.*\/(track|album)\//, "").replace(/\/+$/, "");
        const id = `${slug}-${path}`;
        if (seenIds.has(id)) continue;
        seenIds.add(id);
        releases.push({ id, title, url: absoluteUrl, coverUrl: cover, type });
      }
    }

    return json(
      {
        artist: artistName,
        artistUrl: target,
        bandImageUrl,
        releases,
        count: releases.length,
        resolvedAt: new Date().toISOString(),
      },
      200,
      {
        "Cache-Control": "public, s-maxage=86400, max-age=21600, stale-while-revalidate=43200",
      }
    );
  } catch (err) {
    return json({ error: err.message || String(err) }, 500);
  }
};

function parseClientItems(html) {
  const m = html.match(/data-client-items=(?:"([^"]+)"|'([^']+)')/);
  if (!m) return [];
  const raw = decodeEntities(m[1] || m[2] || "");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parsePageData(html) {
  const m = html.match(/<div[^>]+id="pagedata"[^>]+data-blob=(?:"([^"]+)"|'([^']+)')/);
  if (!m) return null;
  const raw = decodeEntities(m[1] || m[2] || "");
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Bandcamp release shapes vary by endpoint, so accept multiple field names.
function normalizeRelease(it, baseOrigin, slug) {
  if (!it || typeof it !== "object") return null;
  const pageUrl = it.page_url || it.title_link || it.url || "";
  const title = (it.title || "").trim();
  if (!pageUrl || !title) return null;

  const absoluteUrl = pageUrl.startsWith("http") ? pageUrl : `${baseOrigin}${pageUrl}`;

  let type = "other";
  const t = it.type || it.item_type;
  if (t === "a" || t === "album") type = "album";
  else if (t === "t" || t === "track") type = "track";
  else if (/\/track\//.test(pageUrl)) type = "track";
  else if (/\/album\//.test(pageUrl)) type = "album";

  const artId = it.art_id ?? it.artId ?? null;
  const coverUrl = artId ? `https://f4.bcbits.com/img/a${artId}_${ART_SIZE}.jpg` : null;

  const path = pageUrl.replace(/^.*\/(track|album)\//, "").replace(/\/+$/, "");
  const id = `${slug}-${path}`;

  return { id, title, url: absoluteUrl, coverUrl, type };
}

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

export const config = {
  path: "/api/bandcamp-artist",
};
