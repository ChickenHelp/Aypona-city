// AyDigest — Agrégateur d'actualité RSS (zéro dépendance, global fetch Node 18+)
// Endpoint : /.netlify/functions/news?cat=une

const FEEDS = {
  une: [
    ["Le Monde", "https://www.lemonde.fr/rss/une.xml"],
    ["France Info", "https://www.francetvinfo.fr/titres.rss"],
    ["Le Figaro", "https://www.lefigaro.fr/rss/figaro_actualites.xml"],
    ["France 24", "https://www.france24.com/fr/rss"],
  ],
  france: [
    ["France Info", "https://www.francetvinfo.fr/france.rss"],
    ["Le Monde", "https://www.lemonde.fr/politique/rss_full.xml"],
    ["Le Figaro", "https://www.lefigaro.fr/rss/figaro_actualite-france.xml"],
  ],
  monde: [
    ["Le Monde", "https://www.lemonde.fr/international/rss_full.xml"],
    ["France 24", "https://www.france24.com/fr/rss"],
    ["BBC", "https://feeds.bbci.co.uk/news/world/rss.xml"],
    ["France Info", "https://www.francetvinfo.fr/monde.rss"],
  ],
  tech: [
    ["Le Monde Pixels", "https://www.lemonde.fr/pixels/rss_full.xml"],
    ["Numerama", "https://www.numerama.com/feed/"],
    ["Frandroid", "https://www.frandroid.com/feed"],
    ["Clubic", "https://www.clubic.com/feed/news.rss"],
  ],
  eco: [
    ["Les Échos", "https://services.lesechos.fr/rss/les-echos-economie.xml"],
    ["Le Monde Éco", "https://www.lemonde.fr/economie/rss_full.xml"],
    ["La Tribune", "https://www.latribune.fr/rss/rubriques/actualite.html"],
  ],
  sport: [
    ["L'Équipe", "https://www.lequipe.fr/rss/actu_rss.xml"],
    ["France Info", "https://www.francetvinfo.fr/sports.rss"],
    ["Le Figaro Sport", "https://sport24.lefigaro.fr/rssfeeds/sport24-accueil.xml"],
  ],
  culture: [
    ["France Info", "https://www.francetvinfo.fr/culture.rss"],
    ["Le Monde Culture", "https://www.lemonde.fr/culture/rss_full.xml"],
  ],
  sciences: [
    ["Futura", "https://www.futura-sciences.com/rss/actualites.xml"],
    ["France Info", "https://www.francetvinfo.fr/sciences.rss"],
    ["Le Monde Sciences", "https://www.lemonde.fr/sciences/rss_full.xml"],
  ],
};

function decodeEntities(str) {
  if (!str) return "";
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => safeChar(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => safeChar(parseInt(n, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&laquo;/g, "«")
    .replace(/&raquo;/g, "»")
    .replace(/&hellip;/g, "…")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}
function safeChar(code) {
  try { return String.fromCodePoint(code); } catch { return ""; }
}

function firstTag(block, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i");
  const m = block.match(re);
  return m ? m[1] : "";
}

function extractLink(block) {
  // Atom : <link href="..." rel="alternate"/> ou <link href="..."/>
  let m = block.match(/<link[^>]*\bhref="([^"]+)"[^>]*\/?>(?:<\/link>)?/i);
  if (m && m[1]) return m[1];
  // RSS : <link>...</link>
  m = block.match(/<link>([\s\S]*?)<\/link>/i);
  if (m && m[1]) return decodeEntities(m[1]);
  // guid en dernier recours
  m = block.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i);
  if (m && /^https?:\/\//.test(m[1].trim())) return m[1].trim();
  return "";
}

function extractImage(block) {
  let m =
    block.match(/<media:content[^>]*\burl="([^"]+)"/i) ||
    block.match(/<media:thumbnail[^>]*\burl="([^"]+)"/i) ||
    block.match(/<enclosure[^>]*\burl="([^"]+)"[^>]*type="image/i) ||
    block.match(/<enclosure[^>]*type="image[^>]*\burl="([^"]+)"/i);
  if (m && m[1]) return m[1];
  // <img src> dans le contenu/description
  const content = firstTag(block, "content:encoded") || firstTag(block, "description") || firstTag(block, "summary");
  const im = content.match(/<img[^>]*\bsrc="([^"]+)"/i);
  if (im && im[1]) return im[1];
  return "";
}

function parseFeed(xml, source) {
  const items = [];
  const isAtom = /<entry[\s>]/i.test(xml) && !/<item[\s>]/i.test(xml);
  const re = isAtom ? /<entry[\s\S]*?<\/entry>/gi : /<item[\s\S]*?<\/item>/gi;
  const blocks = xml.match(re) || [];
  for (const block of blocks) {
    const title = decodeEntities(firstTag(block, "title"));
    if (!title) continue;
    const link = extractLink(block);
    const rawDesc =
      firstTag(block, "description") ||
      firstTag(block, "summary") ||
      firstTag(block, "content:encoded") ||
      firstTag(block, "content");
    let excerpt = decodeEntities(rawDesc);
    if (excerpt.length > 320) excerpt = excerpt.slice(0, 317) + "…";
    const dateRaw =
      firstTag(block, "pubDate") ||
      firstTag(block, "published") ||
      firstTag(block, "updated") ||
      firstTag(block, "dc:date");
    const ts = dateRaw ? Date.parse(dateRaw.trim()) : NaN;
    items.push({
      title,
      link,
      excerpt,
      image: extractImage(block),
      source,
      date: isNaN(ts) ? Date.now() : ts,
    });
  }
  return items;
}

async function fetchFeed(source, url) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 7000);
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "AyDigest/1.0 (+https://aydigest.netlify.app)",
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
      },
    });
    clearTimeout(t);
    if (!res.ok) return [];
    const xml = await res.text();
    return parseFeed(xml, source);
  } catch {
    return [];
  }
}

exports.handler = async (event) => {
  const cat = (event.queryStringParameters && event.queryStringParameters.cat) || "une";
  const feeds = FEEDS[cat] || FEEDS.une;

  const results = await Promise.all(feeds.map(([s, u]) => fetchFeed(s, u)));
  let articles = results.flat();

  // Déduplication par titre normalisé
  const seen = new Set();
  articles = articles.filter((a) => {
    const key = a.title.toLowerCase().replace(/[^a-z0-9àâäéèêëïîôöùûüç ]/gi, "").slice(0, 60);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  articles.sort((a, b) => b.date - a.date);
  articles = articles.slice(0, 60);

  return {
    statusCode: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
      "Access-Control-Allow-Origin": "*",
    },
    body: JSON.stringify({ cat, count: articles.length, articles }),
  };
};
