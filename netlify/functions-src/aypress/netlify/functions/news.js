// AyPress — Agrégateur RSS (presse française)
// Aucune dépendance externe : fetch natif (Node 18+) + parsing regex.

const FEEDS = {
  une: [
    { src: "France Info", url: "https://www.francetvinfo.fr/titres.rss" },
    { src: "Le Monde", url: "https://www.lemonde.fr/rss/une.xml" },
    { src: "20 Minutes", url: "https://www.20minutes.fr/feeds/rss-une.xml" },
    { src: "Libération", url: "https://www.liberation.fr/arc/outboundfeeds/rss/?outputType=xml" },
  ],
  france: [
    { src: "France Info", url: "https://www.francetvinfo.fr/france.rss" },
    { src: "Le Monde", url: "https://www.lemonde.fr/politique/rss_full.xml" },
    { src: "20 Minutes", url: "https://www.20minutes.fr/feeds/rss-societe.xml" },
  ],
  monde: [
    { src: "France Info", url: "https://www.francetvinfo.fr/monde.rss" },
    { src: "Le Monde", url: "https://www.lemonde.fr/international/rss_full.xml" },
    { src: "20 Minutes", url: "https://www.20minutes.fr/feeds/rss-monde.xml" },
  ],
  eco: [
    { src: "France Info", url: "https://www.francetvinfo.fr/economie.rss" },
    { src: "Le Monde", url: "https://www.lemonde.fr/economie/rss_full.xml" },
    { src: "20 Minutes", url: "https://www.20minutes.fr/feeds/rss-economie.xml" },
  ],
  tech: [
    { src: "Numerama", url: "https://www.numerama.com/feed/" },
    { src: "Le Monde", url: "https://www.lemonde.fr/pixels/rss_full.xml" },
    { src: "France Info", url: "https://www.francetvinfo.fr/internet/rss" },
  ],
  sport: [
    { src: "France Info", url: "https://www.francetvinfo.fr/sports.rss" },
    { src: "Le Monde", url: "https://www.lemonde.fr/sport/rss_full.xml" },
    { src: "20 Minutes", url: "https://www.20minutes.fr/feeds/rss-sport.xml" },
  ],
  culture: [
    { src: "France Info", url: "https://www.francetvinfo.fr/culture.rss" },
    { src: "Le Monde", url: "https://www.lemonde.fr/culture/rss_full.xml" },
    { src: "20 Minutes", url: "https://www.20minutes.fr/feeds/rss-culture.xml" },
  ],
  sciences: [
    { src: "France Info", url: "https://www.francetvinfo.fr/sciences.rss" },
    { src: "Le Monde", url: "https://www.lemonde.fr/sciences/rss_full.xml" },
  ],
};

const UA =
  "Mozilla/5.0 (compatible; AyPress/1.0; +https://ayponaphone.netlify.app)";

const NAMED = {
  lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…",
  laquo: "«", raquo: "»", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”",
  ndash: "–", mdash: "—", deg: "°", middot: "·", bull: "•", euro: "€",
  pound: "£", copy: "©", reg: "®", trade: "™", eacute: "é", egrave: "è",
  ecirc: "ê", euml: "ë", agrave: "à", acirc: "â", aacute: "á", auml: "ä",
  ccedil: "ç", icirc: "î", iuml: "ï", igrave: "ì", ocirc: "ô", ouml: "ö",
  ograve: "ò", oacute: "ó", ugrave: "ù", ucirc: "û", uuml: "ü", uacute: "ú",
  ntilde: "ñ", Eacute: "É", Egrave: "È", Agrave: "À", Ccedil: "Ç", oelig: "œ",
  OElig: "Œ", aelig: "æ", szlig: "ß",
};

function decodeEntities(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => (NAMED[name] !== undefined ? NAMED[name] : m))
    .replace(/&amp;/g, "&");
}

function stripHtml(str = "") {
  return decodeEntities(str)
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block, name) {
  const m = block.match(
    new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, "i")
  );
  return m ? decodeEntities(m[1]).trim() : "";
}

function attr(block, name, a) {
  const m = block.match(new RegExp(`<${name}[^>]*\\b${a}=["']([^"']+)["']`, "i"));
  return m ? decodeEntities(m[1]).trim() : "";
}

function extractImage(block) {
  // priorité : media:content, media:thumbnail, enclosure image, img dans le contenu
  return (
    attr(block, "media:content", "url") ||
    attr(block, "media:thumbnail", "url") ||
    (() => {
      const enc = block.match(/<enclosure[^>]*>/i);
      if (enc && /image/i.test(enc[0])) return attr(enc[0], "enclosure", "url");
      return "";
    })() ||
    (() => {
      const content =
        tag(block, "content:encoded") || tag(block, "description") || "";
      const m = content.match(/<img[^>]*\bsrc=["']([^"']+)["']/i);
      return m ? decodeEntities(m[1]) : "";
    })() ||
    ""
  );
}

function parseFeed(xml, srcName) {
  const items = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const b of blocks) {
    const title = stripHtml(tag(b, "title"));
    let link = tag(b, "link");
    if (!link) link = attr(b, "link", "href"); // atom fallback
    const rawDesc = tag(b, "description") || tag(b, "content:encoded");
    const desc = stripHtml(rawDesc).slice(0, 400);
    const pub = tag(b, "pubDate") || tag(b, "dc:date") || tag(b, "published");
    const ts = pub ? Date.parse(pub) : Date.now();
    if (!title || !link) continue;
    items.push({
      title,
      link: link.trim(),
      desc,
      image: extractImage(b),
      source: srcName,
      ts: isNaN(ts) ? Date.now() : ts,
    });
  }
  return items;
}

async function fetchFeed({ src, url }) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6500);
    const r = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml, */*" },
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!r.ok) return [];
    const xml = await r.text();
    return parseFeed(xml, src);
  } catch {
    return [];
  }
}

exports.handler = async (event) => {
  const cat = (event.queryStringParameters?.cat || "une").toLowerCase();
  const feeds = FEEDS[cat] || FEEDS.une;

  const results = await Promise.all(feeds.map(fetchFeed));
  let items = results.flat();

  // dédoublonnage par titre normalisé
  const seen = new Set();
  items = items.filter((it) => {
    const key = it.title.toLowerCase().replace(/[^a-z0-9àâäéèêëïîôöùûüç]/gi, "").slice(0, 60);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  items.sort((a, b) => b.ts - a.ts);
  items = items.slice(0, 40).map((it, i) => ({ id: i, ...it }));

  return {
    statusCode: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
    body: JSON.stringify({ category: cat, count: items.length, items }),
  };
};
