/* ============================================================
   FORMULA 1 — WIKI v2
   - Local F1 knowledge base (~85 fiches)
   - Favorites, history, random, theme toggle, share
   - Reading progress, related articles, keyboard nav
   - Bug fixes: clean URL hash, scroll behavior, popstate fallback
   ============================================================ */
(function () {
  'use strict';

  // ============================================================
  //  CONFIG
  // ============================================================
  const API_BASE      = 'https://fr.wikipedia.org/w/api.php';
  const ARTICLE_BASE  = 'https://fr.wikipedia.org/wiki/';
  const MAX_HISTORY   = 8;
  const SUGGEST_LIMIT = 8;

  const STORAGE_KEYS = {
    theme: 'f1wiki:theme',
    favorites: 'f1wiki:favorites',
    history: 'f1wiki:history'
  };

  const HIDDEN_SECTION_TITLES = new Set([
    'références', 'references', 'voir aussi', 'see also',
    'notes et références', 'notes', 'liens externes', 'external links',
    'bibliographie', 'bibliography', 'articles connexes',
    'sur les autres projets wikimedia'
  ]);

  // F1 popular articles for the home grid
  const POPULAR_TITLES = [
    'Formule 1',
    'Ayrton Senna',
    'Michael Schumacher',
    'Lewis Hamilton',
    'Max Verstappen',
    'Scuderia Ferrari',
    'Circuit de Monaco',
    'Championnat du monde de Formule 1'
  ];

  // ============================================================
  //  F1 DATABASE — curated fiches organized by category
  // ============================================================
  const F1_DB = {
    pilotes: {
      label: 'Pilotes',
      shortLabel: 'Tous les pilotes du paddock',
      icon: '🏁',
      subcategories: [
        {
          id: 'actifs',
          label: 'Saison actuelle',
          items: [
            { title: 'Max Verstappen',    meta: '#1 · Red Bull Racing · 🇳🇱' },
            { title: 'Lewis Hamilton',    meta: '#44 · Ferrari · 🇬🇧' },
            { title: 'Charles Leclerc',   meta: '#16 · Ferrari · 🇲🇨' },
            { title: 'Lando Norris',      meta: '#4 · McLaren · 🇬🇧' },
            { title: 'Oscar Piastri',     meta: '#81 · McLaren · 🇦🇺' },
            { title: 'George Russell',    meta: '#63 · Mercedes · 🇬🇧' },
            { title: 'Carlos Sainz Jr.',  meta: '#55 · Williams · 🇪🇸' },
            { title: 'Fernando Alonso',   meta: '#14 · Aston Martin · 🇪🇸' },
            { title: 'Lance Stroll',      meta: '#18 · Aston Martin · 🇨🇦' },
            { title: 'Pierre Gasly',      meta: '#10 · Alpine · 🇫🇷' },
            { title: 'Esteban Ocon',      meta: '#31 · Haas · 🇫🇷' },
            { title: 'Yuki Tsunoda',      meta: '#22 · Red Bull · 🇯🇵' },
            { title: 'Alexander Albon',   meta: '#23 · Williams · 🇹🇭' },
            { title: 'Nico Hülkenberg',   meta: '#27 · Sauber · 🇩🇪' },
            { title: 'Liam Lawson',       meta: '#30 · Racing Bulls · 🇳🇿' },
            { title: 'Oliver Bearman',    meta: '#87 · Haas · 🇬🇧' },
            { title: 'Andrea Kimi Antonelli', meta: '#12 · Mercedes · 🇮🇹' },
            { title: 'Gabriel Bortoleto', meta: '#5 · Sauber · 🇧🇷' }
          ]
        },
        {
          id: 'champions',
          label: 'Champions du monde',
          items: [
            { title: 'Juan Manuel Fangio',       meta: '5× champion · 🇦🇷 · 1951–1957' },
            { title: 'Jim Clark',                meta: '2× champion · 🇬🇧 · 1963, 1965' },
            { title: 'Jackie Stewart',           meta: '3× champion · 🇬🇧 · 1969–1973' },
            { title: 'Niki Lauda',               meta: '3× champion · 🇦🇹 · 1975–1984' },
            { title: 'Alain Prost',              meta: '4× champion · 🇫🇷 · 1985–1993' },
            { title: 'Ayrton Senna',             meta: '3× champion · 🇧🇷 · 1988–1991' },
            { title: 'Nelson Piquet',            meta: '3× champion · 🇧🇷 · 1981–1987' },
            { title: 'Nigel Mansell',            meta: 'Champion 1992 · 🇬🇧' },
            { title: 'Mika Häkkinen',            meta: '2× champion · 🇫🇮 · 1998–1999' },
            { title: 'Michael Schumacher',       meta: '7× champion · 🇩🇪 · 1994–2004' },
            { title: 'Kimi Räikkönen',           meta: 'Champion 2007 · 🇫🇮' },
            { title: 'Jenson Button',            meta: 'Champion 2009 · 🇬🇧' },
            { title: 'Sebastian Vettel',         meta: '4× champion · 🇩🇪 · 2010–2013' },
            { title: 'Nico Rosberg',             meta: 'Champion 2016 · 🇩🇪' },
            { title: 'Damon Hill',               meta: 'Champion 1996 · 🇬🇧' },
            { title: 'Jacques Villeneuve',       meta: 'Champion 1997 · 🇨🇦' }
          ]
        },
        {
          id: 'legendes',
          label: 'Légendes & icônes',
          items: [
            { title: 'Stirling Moss',     meta: 'Le plus grand sans titre · 🇬🇧' },
            { title: 'Gilles Villeneuve', meta: 'Mythique #27 · 🇨🇦 · 1977–1982' },
            { title: 'Ronnie Peterson',   meta: 'Le Suédois volant · 🇸🇪' },
            { title: 'François Cevert',   meta: 'Étoile filante · 🇫🇷' },
            { title: 'Didier Pironi',     meta: 'Vice-champion 1982 · 🇫🇷' },
            { title: 'Alberto Ascari',    meta: '2× champion · 🇮🇹 · 1952–1953' },
            { title: 'Graham Hill',       meta: 'Triple couronne · 🇬🇧' },
            { title: 'Jochen Rindt',      meta: 'Champion à titre posthume 1970 · 🇦🇹' },
            { title: 'Emerson Fittipaldi',meta: '2× champion · 🇧🇷 · 1972, 1974' },
            { title: 'James Hunt',        meta: 'Champion 1976 · 🇬🇧' },
            { title: 'Mario Andretti',    meta: 'Champion 1978 · 🇺🇸' },
            { title: 'Patrick Depailler', meta: 'Le grimpeur · 🇫🇷' }
          ]
        }
      ]
    },

    ecuries: {
      label: 'Écuries',
      shortLabel: 'Constructeurs et teams',
      icon: '🏎️',
      subcategories: [
        {
          id: 'actuelles',
          label: 'Sur la grille',
          items: [
            { title: 'Scuderia Ferrari',           meta: 'Maranello · depuis 1950 · 🇮🇹' },
            { title: 'Mercedes Grand Prix',        meta: 'Brackley · depuis 2010 · 🇩🇪' },
            { title: 'Red Bull Racing',            meta: 'Milton Keynes · depuis 2005 · 🇦🇹' },
            { title: 'McLaren Racing',             meta: 'Woking · depuis 1966 · 🇬🇧' },
            { title: 'Aston Martin F1 Team',       meta: 'Silverstone · depuis 2021 · 🇬🇧' },
            { title: 'Williams F1 Team',           meta: 'Grove · depuis 1977 · 🇬🇧' },
            { title: 'Alpine F1 Team',             meta: 'Enstone · depuis 2021 · 🇫🇷' },
            { title: 'Haas F1 Team',               meta: 'Kannapolis · depuis 2016 · 🇺🇸' },
            { title: 'Sauber',                     meta: 'Hinwil · depuis 1993 · 🇨🇭' },
            { title: 'Visa Cash App RB F1 Team',   meta: 'Faenza · depuis 2024 · 🇮🇹' }
          ]
        },
        {
          id: 'historiques',
          label: 'Écuries mythiques',
          items: [
            { title: 'Brabham',                    meta: '1962–1992 · 🇬🇧 · 4 titres' },
            { title: 'Lotus (Formule 1)',          meta: '1958–1994 · 🇬🇧 · 7 titres' },
            { title: 'Tyrrell Racing',             meta: '1968–1998 · 🇬🇧' },
            { title: 'Renault en Formule 1',       meta: '1977–2011, 2016+ · 🇫🇷' },
            { title: 'Jordan Grand Prix',          meta: '1991–2005 · 🇮🇪' },
            { title: 'British American Racing',    meta: '1999–2005 · 🇬🇧' },
            { title: 'Honda Racing F1',            meta: '2006–2008 · 🇯🇵' },
            { title: 'Toyota en Formule 1',        meta: '2002–2009 · 🇯🇵' },
            { title: 'BRM',                        meta: '1950–1977 · 🇬🇧' },
            { title: 'Cooper Car Company',         meta: '1950–1968 · 🇬🇧 · pionnier moteur arrière' },
            { title: 'Ligier',                     meta: '1976–1996 · 🇫🇷' },
            { title: 'Matra',                      meta: '1968–1972 · 🇫🇷' }
          ]
        }
      ]
    },

    circuits: {
      label: 'Circuits',
      shortLabel: 'Tracés du calendrier',
      icon: '🛣️',
      subcategories: [
        {
          id: 'actuels',
          label: 'Calendrier actuel',
          items: [
            { title: 'Circuit de Monaco',                meta: 'Monte-Carlo · 🇲🇨 · 3,337 km' },
            { title: 'Circuit de Spa-Francorchamps',     meta: 'Stavelot · 🇧🇪 · 7,004 km' },
            { title: 'Circuit de Silverstone',           meta: 'Northamptonshire · 🇬🇧' },
            { title: 'Autodromo Nazionale Monza',        meta: 'Monza · 🇮🇹 · "La Pista Magica"' },
            { title: 'Suzuka International Racing Course', meta: 'Suzuka · 🇯🇵 · forme en 8' },
            { title: 'Circuit des Amériques',            meta: 'Austin · 🇺🇸 · depuis 2012' },
            { title: 'Marina Bay Street Circuit',        meta: 'Singapour · 🇸🇬 · nocturne' },
            { title: 'Bahreïn International Circuit',    meta: 'Sakhir · 🇧🇭' },
            { title: 'Yas Marina Circuit',               meta: 'Abou Dabi · 🇦🇪 · nocturne' },
            { title: 'Autódromo José Carlos Pace',       meta: 'Interlagos · São Paulo · 🇧🇷' },
            { title: 'Hungaroring',                      meta: 'Budapest · 🇭🇺 · depuis 1986' },
            { title: 'Circuit Gilles-Villeneuve',        meta: 'Montréal · 🇨🇦' },
            { title: 'Autodromo Enzo e Dino Ferrari',    meta: 'Imola · 🇮🇹' },
            { title: 'Circuit de Zandvoort',             meta: 'Zandvoort · 🇳🇱' },
            { title: 'Las Vegas Strip Circuit',          meta: 'Las Vegas · 🇺🇸 · depuis 2023' },
            { title: 'Circuit de Jeddah',                meta: 'Djeddah · 🇸🇦 · le plus rapide en ville' },
            { title: 'Lusail International Circuit',     meta: 'Lusail · 🇶🇦' },
            { title: 'Albert Park Circuit',              meta: 'Melbourne · 🇦🇺' },
            { title: 'Bakou City Circuit',               meta: 'Bakou · 🇦🇿' },
            { title: 'Miami International Autodrome',    meta: 'Miami Gardens · 🇺🇸 · depuis 2022' },
            { title: 'Red Bull Ring',                    meta: 'Spielberg · 🇦🇹' },
            { title: 'Circuit de Barcelone-Catalogne',   meta: 'Montmeló · 🇪🇸' },
            { title: 'Shanghai International Circuit',   meta: 'Shanghai · 🇨🇳' }
          ]
        },
        {
          id: 'historiques',
          label: 'Tracés mythiques',
          items: [
            { title: 'Nürburgring',           meta: 'Eifel · 🇩🇪 · "L\'Enfer Vert"' },
            { title: 'Circuit Paul Ricard',   meta: 'Le Castellet · 🇫🇷' },
            { title: 'Hockenheimring',        meta: 'Hockenheim · 🇩🇪' },
            { title: 'Circuit de Magny-Cours',meta: 'Nevers · 🇫🇷 · 1991–2008' },
            { title: 'Adelaide Street Circuit', meta: 'Adélaïde · 🇦🇺 · 1985–1995' },
            { title: 'Circuit d\'Estoril',    meta: 'Estoril · 🇵🇹' },
            { title: 'Circuit de Mugello',    meta: 'Mugello · 🇮🇹' },
            { title: 'Sochi Autodrom',        meta: 'Sotchi · 🇷🇺 · suspendu' }
          ]
        }
      ]
    },

    concepts: {
      label: 'Concepts',
      shortLabel: 'Règles & technique',
      icon: '🚥',
      subcategories: [
        {
          id: 'tous',
          label: 'Tous les concepts',
          items: [
            { title: 'Drag Reduction System',  meta: 'DRS · aileron mobile · depuis 2011' },
            { title: 'Système de récupération de l\'énergie cinétique', meta: 'KERS · 2009–2013' },
            { title: 'Pole position',          meta: 'Première place sur la grille' },
            { title: 'Voiture de sécurité',    meta: 'Safety Car · neutralisation' },
            { title: 'Halo (Formule 1)',       meta: 'Protection cockpit · depuis 2018' },
            { title: 'Stand de ravitaillement',meta: 'Pit-stop · arrêt aux stands' },
            { title: 'Pneumatique en sport automobile', meta: 'Slicks, intermédiaires, pluie' },
            { title: 'Aérodynamique en Formule 1', meta: 'Charge & traînée · vortex' },
            { title: 'Effet de sol (course automobile)', meta: 'Ground effect · depuis 2022' },
            { title: 'Course sprint (Formule 1)', meta: 'Format court · depuis 2021' },
            { title: 'Drapeau en sport automobile', meta: 'Codes de signalisation' },
            { title: 'Tour rapide',            meta: 'Best lap · point bonus' },
            { title: 'Hat-trick (Formule 1)',  meta: 'Pole + victoire + meilleur tour' },
            { title: 'Power-unit',             meta: 'Groupe motopropulseur hybride' }
          ]
        }
      ]
    },

    saisons: {
      label: 'Saisons',
      shortLabel: 'Championnats par année',
      icon: '📅',
      subcategories: [
        {
          id: 'recentes',
          label: 'Récentes',
          items: [
            { title: 'Championnat du monde de Formule 1 2025', meta: 'Saison 2025' },
            { title: 'Championnat du monde de Formule 1 2024', meta: 'Saison 2024' },
            { title: 'Championnat du monde de Formule 1 2023', meta: 'Saison 2023' },
            { title: 'Championnat du monde de Formule 1 2022', meta: 'Saison 2022 · nouv. règlement' },
            { title: 'Championnat du monde de Formule 1 2021', meta: 'Saison 2021 · Verstappen vs Hamilton' },
            { title: 'Championnat du monde de Formule 1 2020', meta: 'Saison 2020 · COVID' },
            { title: 'Championnat du monde de Formule 1 2019', meta: 'Saison 2019' },
            { title: 'Championnat du monde de Formule 1 2018', meta: 'Saison 2018' }
          ]
        },
        {
          id: 'historiques',
          label: 'Saisons marquantes',
          items: [
            { title: 'Championnat du monde de Formule 1 2008', meta: 'Hamilton sacré au dernier virage' },
            { title: 'Championnat du monde de Formule 1 2007', meta: 'Räikkönen titré' },
            { title: 'Championnat du monde de Formule 1 1994', meta: 'Senna · Imola' },
            { title: 'Championnat du monde de Formule 1 1988', meta: 'Senna vs Prost' },
            { title: 'Championnat du monde de Formule 1 1976', meta: 'Hunt vs Lauda' },
            { title: 'Championnat du monde de Formule 1 1950', meta: 'Saison inaugurale' }
          ]
        }
      ]
    },

    trophees: {
      label: 'Trophées',
      shortLabel: 'Titres et récompenses',
      icon: '🏆',
      subcategories: [
        {
          id: 'tous',
          label: 'Tous les titres',
          items: [
            { title: 'Championnat du monde de Formule 1',                meta: 'Création FIA · 1950' },
            { title: 'Championnat du monde des pilotes de Formule 1',    meta: 'Titre individuel' },
            { title: 'Championnat du monde des constructeurs de Formule 1', meta: 'Titre des écuries' },
            { title: 'Triple couronne de l\'automobile',                  meta: 'Monaco + Indy 500 + Le Mans' },
            { title: 'Trophée Lorenzo-Bandini',                          meta: 'Récompense annuelle' }
          ]
        }
      ]
    }
  };

  // Build a flat pool of all titles for the random feature
  const ALL_F1_TITLES = (() => {
    const out = [];
    Object.values(F1_DB).forEach(cat => {
      cat.subcategories.forEach(sub => {
        sub.items.forEach(item => out.push(item.title));
      });
    });
    return out;
  })();

  // Lookup: which category does a title belong to (for related articles)
  function findItemCategory(title) {
    for (const [catId, cat] of Object.entries(F1_DB)) {
      for (const sub of cat.subcategories) {
        if (sub.items.some(i => i.title === title)) {
          return { catId, subId: sub.id, items: sub.items };
        }
      }
    }
    return null;
  }

  // ============================================================
  //  STATE
  // ============================================================
  const els = {};                  // cached DOM refs
  const summariesCache = new Map();// titlesKey -> [{title, description, thumbnail}]
  let appState = { view: 'home' };
  let suggestController = null;
  let articleController = null;
  let kbdActiveIndex = -1;         // active suggestion index

  // ============================================================
  //  STORAGE
  // ============================================================
  const Storage = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); }
      catch { /* quota or disabled, ignore */ }
    }
  };

  // ============================================================
  //  THEME
  // ============================================================
  const mediaLight = matchMedia('(prefers-color-scheme: light)');

  function applyTheme(mode) {
    // mode: 'auto' | 'light' | 'dark'
    const html = document.documentElement;
    const actual = (mode === 'auto')
      ? (mediaLight.matches ? 'light' : 'dark')
      : mode;
    html.classList.remove('theme-light', 'theme-dark');
    html.classList.add(actual === 'light' ? 'theme-light' : 'theme-dark');

    // Update theme-color meta for browser chrome
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', actual === 'light' ? '#FFFFFF' : '#0B0E13');
    }

    Storage.set(STORAGE_KEYS.theme, mode);
    if (els.themeBtn) {
      els.themeBtn.dataset.mode = mode;
      els.themeBtn.setAttribute('aria-label',
        mode === 'auto' ? 'Thème automatique'
        : mode === 'light' ? 'Thème clair'
        : 'Thème sombre');
    }
  }

  function cycleTheme() {
    const current = Storage.get(STORAGE_KEYS.theme, 'auto');
    const next = current === 'auto' ? 'dark'
              : current === 'dark' ? 'light'
              : 'auto';
    applyTheme(next);
    showToast(
      next === 'auto'  ? 'Thème : automatique' :
      next === 'dark'  ? 'Thème : sombre' :
                         'Thème : clair'
    );
  }

  // ============================================================
  //  DOM HELPERS
  // ============================================================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k === 'html') node.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (k in node) node[k] = v;
      else node.setAttribute(k, v);
    }
    (Array.isArray(children) ? children : [children]).forEach(c => {
      if (c == null) return;
      node.append(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[m]));
  }

  function debounce(fn, wait) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function getInitials(title) {
    const words = String(title).trim().split(/\s+/);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  // ============================================================
  //  TOAST
  // ============================================================
  let toastTimer = null;
  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    // Force reflow so transition triggers
    void els.toast.offsetWidth;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('show');
      setTimeout(() => { els.toast.hidden = true; }, 280);
    }, 2200);
  }

  // ============================================================
  //  API (Wikipedia)
  // ============================================================
  function buildUrl(base, params) {
    const url = new URL(base);
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
    return url.toString();
  }

  async function apiPrefixSearch(query, signal) {
    const url = buildUrl(API_BASE, {
      action: 'opensearch',
      format: 'json',
      origin: '*',
      search: query,
      limit: SUGGEST_LIMIT,
      namespace: 0
    });
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('Erreur réseau');
    const data = await res.json();
    // data: [query, [titles], [descriptions], [urls]]
    return (data[1] || []).map((title, i) => ({
      title,
      description: data[2][i] || ''
    }));
  }

  async function apiFullSearch(query, signal) {
    const url = buildUrl(API_BASE, {
      action: 'query',
      format: 'json',
      origin: '*',
      list: 'search',
      srsearch: query,
      srlimit: 20,
      srprop: 'snippet|titlesnippet'
    });
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('Erreur réseau');
    const data = await res.json();
    return (data.query?.search || []).map(r => ({
      title: r.title,
      snippet: r.snippet
    }));
  }

  async function apiGetSummaries(titles, signal) {
    if (!titles.length) return [];
    const url = buildUrl(API_BASE, {
      action: 'query',
      format: 'json',
      origin: '*',
      prop: 'pageimages|description',
      piprop: 'thumbnail',
      pithumbsize: 200,
      titles: titles.join('|'),
      redirects: 1
    });
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('Erreur réseau');
    const data = await res.json();
    const pages = data.query?.pages || {};
    // Build a map of normalized titles
    const norm = {};
    (data.query?.normalized || []).forEach(n => { norm[n.from] = n.to; });
    (data.query?.redirects || []).forEach(r => { norm[r.from] = r.to; });
    return titles.map(orig => {
      const target = norm[orig] || orig;
      const page = Object.values(pages).find(p => p.title === target) || {};
      return {
        title: orig,
        description: page.description || '',
        thumbnail: page.thumbnail?.source || null
      };
    });
  }

  async function apiGetArticle(title, signal) {
    // Run parse + page meta in parallel for speed.
    // The previous REST v1 mobile-sections endpoint was decommissioned
    // by Wikimedia (Mobile Content Service deprecated July 2023).
    // We now use the stable MediaWiki Action API.
    const [parseData, meta] = await Promise.all([
      apiParseArticle(title, signal),
      apiPageMeta(title, signal).catch(() => ({ description: '', thumbnail: null }))
    ]);
    return {
      title: parseData.displaytitle || parseData.title || title,
      canonicalTitle: parseData.title || title,
      description: meta.description,
      heroImage: meta.thumbnail,
      html: parseData.text || ''
    };
  }

  async function apiParseArticle(title, signal) {
    const url = buildUrl(API_BASE, {
      action: 'parse',
      format: 'json',
      formatversion: 2,
      origin: '*',
      page: title,
      prop: 'text|displaytitle',
      redirects: 1,
      disableeditsection: 1,
      disabletoc: 1
    });
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('Erreur réseau');
    const data = await res.json();
    if (data.error) {
      if (data.error.code === 'missingtitle' || data.error.code === 'invalidtitle') {
        throw new Error('Article introuvable.');
      }
      throw new Error(data.error.info || 'Erreur API');
    }
    return data.parse || {};
  }

  async function apiPageMeta(title, signal) {
    const url = buildUrl(API_BASE, {
      action: 'query',
      format: 'json',
      formatversion: 2,
      origin: '*',
      titles: title,
      prop: 'pageimages|description',
      piprop: 'original|thumbnail',
      pithumbsize: 800,
      redirects: 1
    });
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('Erreur réseau');
    const data = await res.json();
    const page = (data.query?.pages || [])[0] || {};
    return {
      description: page.description || '',
      thumbnail: page.original?.source || page.thumbnail?.source || null
    };
  }

  async function getSubcategoryItems(catId, subId, signal) {
    const cat = F1_DB[catId];
    if (!cat) return [];
    const sub = cat.subcategories.find(s => s.id === subId);
    if (!sub) return [];
    const titles = sub.items.map(i => i.title);
    const cacheKey = titles.join('|');
    if (summariesCache.has(cacheKey)) {
      return mergeWithSummaries(sub.items, summariesCache.get(cacheKey));
    }
    try {
      const summaries = await apiGetSummaries(titles, signal);
      summariesCache.set(cacheKey, summaries);
      return mergeWithSummaries(sub.items, summaries);
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      // Network failure: still show without thumbs
      return sub.items.map(i => ({ ...i, thumbnail: null, description: '' }));
    }
  }

  function mergeWithSummaries(items, summaries) {
    return items.map((item, i) => ({
      ...item,
      thumbnail: summaries[i]?.thumbnail || null,
      description: summaries[i]?.description || ''
    }));
  }

  // ============================================================
  //  FAVORITES & HISTORY
  // ============================================================
  function getFavorites() { return Storage.get(STORAGE_KEYS.favorites, []); }
  function isFavorite(title) { return getFavorites().includes(title); }

  function toggleFavorite(title) {
    const favs = getFavorites();
    const idx = favs.indexOf(title);
    if (idx >= 0) {
      favs.splice(idx, 1);
      Storage.set(STORAGE_KEYS.favorites, favs);
      showToast('Retiré des favoris');
      return false;
    }
    favs.unshift(title);
    Storage.set(STORAGE_KEYS.favorites, favs.slice(0, 50));
    showToast('Ajouté aux favoris ❤️');
    return true;
  }

  function clearFavorites() {
    Storage.set(STORAGE_KEYS.favorites, []);
    renderFavorites();
    showToast('Favoris effacés');
  }

  function getHistory() { return Storage.get(STORAGE_KEYS.history, []); }

  function addToHistory(title) {
    const hist = getHistory().filter(t => t !== title);
    hist.unshift(title);
    Storage.set(STORAGE_KEYS.history, hist.slice(0, MAX_HISTORY));
  }

  function clearHistory() {
    Storage.set(STORAGE_KEYS.history, []);
    renderHistory();
    showToast('Historique effacé');
  }

  function removeFromHistory(title) {
    const hist = getHistory().filter(t => t !== title);
    Storage.set(STORAGE_KEYS.history, hist);
    renderHistory();
  }

  // ============================================================
  //  ARTICLE PROCESSING
  // ============================================================
  function processArticleHtml(html, articleTitle) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;

    // Remove unwanted elements
    tmp.querySelectorAll(
      '.mw-editsection, .reference-only, .navbox, .metadata, .ambox, .noprint, .mw-empty-elt, .hatnote, .references, .reflist, .gallery, style, script'
    ).forEach(n => n.remove());

    // Process internal links: convert wiki links to in-app navigation
    tmp.querySelectorAll('a[href]').forEach(a => {
      const href = a.getAttribute('href');
      if (!href) return;
      // Wiki internal: ./Title or /wiki/Title
      let target = null;
      if (href.startsWith('./')) target = decodeURIComponent(href.slice(2));
      else if (href.startsWith('/wiki/')) target = decodeURIComponent(href.slice(6));

      if (target) {
        // Strip any anchor
        const hashIdx = target.indexOf('#');
        const cleanTitle = (hashIdx >= 0 ? target.slice(0, hashIdx) : target).replace(/_/g, ' ');
        a.href = '#' + encodeURIComponent(cleanTitle);
        a.dataset.wikiTitle = cleanTitle;
        a.classList.remove('external');
      } else if (/^https?:\/\//.test(href)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.classList.add('external');
      }
    });

    // Fix images: remove srcset that uses //, ensure they have absolute URLs
    tmp.querySelectorAll('img').forEach(img => {
      const src = img.getAttribute('src');
      if (src && src.startsWith('//')) img.src = 'https:' + src;
      const srcset = img.getAttribute('srcset');
      if (srcset) {
        img.srcset = srcset.replace(/(^|, )\/\//g, '$1https://');
      }
      img.loading = 'lazy';
      img.decoding = 'async';
      if (!img.alt) img.alt = '';
    });

    return tmp.innerHTML;
  }

  function renderArticleBody(html, articleTitle) {
    if (!html) return { leadHtml: '', sectionsHtml: '' };

    const tmp = document.createElement('div');
    tmp.innerHTML = html;

    // Action API parse output is wrapped in a div.mw-parser-output
    const root = tmp.querySelector('.mw-parser-output') || tmp;

    // Pre-clean junk before splitting (also done in processArticleHtml,
    // but doing it now avoids splitting on a junk h2)
    root.querySelectorAll(
      '.mw-editsection, .reference-only, .navbox, .metadata, .ambox, ' +
      '.noprint, .mw-empty-elt, .hatnote, .references, .reflist, ' +
      '.gallery, .mw-jump-link, style, script, link'
    ).forEach(n => n.remove());

    // Split into lead + h2-delimited sections
    const lead = [];
    const sections = [];
    let currentSection = null;

    function isHeading2(node) {
      if (!node || node.nodeType !== 1) return false;
      if (node.tagName === 'H2') return true;
      // Newer Parsoid output wraps headings in <div class="mw-heading mw-heading2">
      if (node.classList && node.classList.contains('mw-heading2')) return true;
      return false;
    }

    function pushCurrent() {
      if (currentSection && currentSection.nodes.length) {
        sections.push(currentSection);
      }
    }

    Array.from(root.children).forEach(child => {
      if (isHeading2(child)) {
        pushCurrent();
        const headingEl = child.querySelector('h2') || child;
        // Strip nested edit links / span wrappers
        const titleText = (headingEl.textContent || '').trim();
        currentSection = { title: titleText, nodes: [] };
      } else {
        if (currentSection) currentSection.nodes.push(child);
        else                lead.push(child);
      }
    });
    pushCurrent();

    // Render lead
    const leadDiv = document.createElement('div');
    lead.forEach(n => leadDiv.appendChild(n.cloneNode(true)));
    const leadHtml = processArticleHtml(leadDiv.innerHTML, articleTitle);

    // Render sections, filtering out reference-only or hidden ones
    const sectionsHtml = sections
      .filter(s => s.title && !HIDDEN_SECTION_TITLES.has(s.title.toLowerCase().trim()))
      .map(s => {
        const wrap = document.createElement('div');
        s.nodes.forEach(n => wrap.appendChild(n.cloneNode(true)));
        const inner = processArticleHtml(wrap.innerHTML, articleTitle);
        if (!inner.trim()) return '';
        return `
          <details class="article-section">
            <summary class="section-summary">
              <span class="section-summary-text">${escapeHtml(s.title)}</span>
              <svg class="summary-chevron" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </summary>
            <div class="section-content">${inner}</div>
          </details>
        `;
      })
      .filter(Boolean)
      .join('');

    return { leadHtml, sectionsHtml };
  }

  function renderRelatedArticles(currentTitle) {
    const found = findItemCategory(currentTitle);
    if (!found) return '';
    const others = found.items.filter(i => i.title !== currentTitle);
    if (!others.length) return '';
    // Pick up to 6 random siblings
    const shuffled = others.sort(() => Math.random() - 0.5).slice(0, 6);
    const pills = shuffled.map(item =>
      `<li><a class="related-pill" href="#${encodeURIComponent(item.title)}" data-wiki-title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</a></li>`
    ).join('');
    return `
      <section class="related-block">
        <h3 class="related-title">Voir aussi</h3>
        <ul class="related-list">${pills}</ul>
      </section>
    `;
  }

  // ============================================================
  //  RENDERERS
  // ============================================================
  function renderTopics() {
    const html = Object.entries(F1_DB).map(([id, cat]) => {
      const count = cat.subcategories.reduce((n, s) => n + s.items.length, 0);
      return `
        <li>
          <button class="category-card" data-cat="${id}" type="button">
            <span class="category-card-emoji" aria-hidden="true">${cat.icon}</span>
            <span class="category-card-text">
              <span class="category-card-label">${escapeHtml(cat.label)}</span>
              <span class="category-card-count">${count} fiches</span>
            </span>
          </button>
        </li>
      `;
    }).join('');
    els.topicsList.innerHTML = html;
  }

  function buildCardItemHtml(item, { positionLabel = null, removable = false } = {}) {
    const initials = getInitials(item.title);
    const thumb = item.thumbnail
      ? `<span class="card-thumb"><img src="${item.thumbnail}" alt="" loading="lazy" /></span>`
      : `<span class="card-thumb" aria-hidden="true">${initials}</span>`;
    const desc = item.description || item.meta || '';
    const descHtml = desc ? `<span class="card-desc">${escapeHtml(desc)}</span>` : '';
    const positionHtml = positionLabel ? `<span class="card-position">${positionLabel}</span>` : '';
    const removeHtml = removable
      ? `<span class="card-remove" data-remove="${escapeHtml(item.title)}" role="button" tabindex="0" aria-label="Retirer ${escapeHtml(item.title)}">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
          </svg>
        </span>`
      : '';
    return `
      <li>
        <button class="card-item" type="button" data-title="${escapeHtml(item.title)}">
          ${thumb}
          <span class="card-text">
            <span class="card-title">${escapeHtml(item.title)}</span>
            ${descHtml}
          </span>
          ${positionHtml}${removeHtml}
        </button>
      </li>
    `;
  }

  async function loadPopular() {
    try {
      const summaries = await apiGetSummaries(POPULAR_TITLES);
      els.popularList.innerHTML = summaries
        .map((item, i) => buildCardItemHtml(item, { positionLabel: 'P' + (i + 1) }))
        .join('');
    } catch (e) {
      // Fallback without thumbnails
      els.popularList.innerHTML = POPULAR_TITLES
        .map((title, i) => buildCardItemHtml({ title }, { positionLabel: 'P' + (i + 1) }))
        .join('');
    }
  }

  function renderHistory() {
    const hist = getHistory();
    if (!hist.length) {
      els.historyBlock.hidden = true;
      els.historyList.innerHTML = '';
      return;
    }
    els.historyBlock.hidden = false;
    els.historyList.innerHTML = hist
      .map(title => buildCardItemHtml({ title }, { removable: true }))
      .join('');
  }

  async function renderFavorites() {
    const favs = getFavorites();
    if (!favs.length) {
      els.favoritesBlock.hidden = true;
      els.favoritesList.innerHTML = '';
      return;
    }
    els.favoritesBlock.hidden = false;
    // Show titles right away, then enrich with thumbnails
    els.favoritesList.innerHTML = favs
      .map(title => buildCardItemHtml({ title }, { removable: true }))
      .join('');
    try {
      const summaries = await apiGetSummaries(favs);
      els.favoritesList.innerHTML = summaries
        .map(item => buildCardItemHtml(item, { removable: true }))
        .join('');
    } catch { /* ignore */ }
  }

  function renderSuggestions(items) {
    kbdActiveIndex = -1;
    if (!items.length) {
      els.suggestions.hidden = true;
      els.searchInput.setAttribute('aria-expanded', 'false');
      return;
    }
    els.suggestions.innerHTML = items.map((item, i) => `
      <button class="suggestion-item" type="button" data-title="${escapeHtml(item.title)}" data-idx="${i}" role="option">
        <span class="suggestion-thumb" aria-hidden="true">${getInitials(item.title)}</span>
        <span class="suggestion-text">
          <span class="suggestion-title">${escapeHtml(item.title)}</span>
          ${item.description ? `<span class="suggestion-desc">${escapeHtml(item.description)}</span>` : ''}
        </span>
      </button>
    `).join('');
    els.suggestions.hidden = false;
    els.searchInput.setAttribute('aria-expanded', 'true');
  }

  function renderSearchResults(items, query) {
    els.resultsHeading.textContent = `${items.length} résultat${items.length > 1 ? 's' : ''} pour « ${query} »`;
    if (!items.length) {
      els.searchResults.innerHTML = '';
      els.emptyState.hidden = false;
      return;
    }
    els.emptyState.hidden = true;
    els.searchResults.innerHTML = items.map(r => `
      <li>
        <button class="result-item" type="button" data-title="${escapeHtml(r.title)}">
          <span class="result-thumb" aria-hidden="true">${getInitials(r.title)}</span>
          <span class="result-text">
            <span class="result-title">${escapeHtml(r.title)}</span>
            <span class="result-desc result-snippet">${r.snippet || ''}</span>
          </span>
        </button>
      </li>
    `).join('');
  }

  async function renderCategoryView(catId, subId) {
    const cat = F1_DB[catId];
    if (!cat) return;
    const sub = cat.subcategories.find(s => s.id === subId) || cat.subcategories[0];
    const activeSubId = sub.id;

    els.categoryEyebrow.textContent = cat.shortLabel || 'Catégorie';
    els.categoryTitle.textContent = cat.label;
    const totalCount = cat.subcategories.reduce((n, s) => n + s.items.length, 0);
    els.categoryCount.textContent = `${totalCount} fiches dans le paddock`;

    // Sub-category tabs
    els.subcatTabs.innerHTML = cat.subcategories.map(s => `
      <button class="subcat-tab" role="tab" type="button"
              aria-selected="${s.id === activeSubId}"
              data-cat="${catId}" data-sub="${s.id}">
        ${escapeHtml(s.label)}
      </button>
    `).join('');

    // Render skeleton items immediately, enrich with thumbs after
    els.entityList.innerHTML = sub.items.map(item => buildEntityItemHtml(item)).join('');

    // Then enrich
    try {
      const enriched = await getSubcategoryItems(catId, activeSubId);
      els.entityList.innerHTML = enriched.map(item => buildEntityItemHtml(item)).join('');
    } catch (e) {
      if (e.name !== 'AbortError') {
        // keep the skeleton without thumbs
      }
    }
  }

  function buildEntityItemHtml(item) {
    const initials = getInitials(item.title);
    const thumb = item.thumbnail
      ? `<span class="entity-thumb"><img src="${item.thumbnail}" alt="" loading="lazy" /></span>`
      : `<span class="entity-thumb" aria-hidden="true">${initials}</span>`;
    const meta = item.meta || item.description || '';
    return `
      <li>
        <button class="entity-item" type="button" data-title="${escapeHtml(item.title)}">
          ${thumb}
          <span class="entity-text">
            <span class="entity-title">${escapeHtml(item.title)}</span>
            ${meta ? `<span class="entity-meta">${escapeHtml(meta)}</span>` : ''}
          </span>
          <svg class="entity-chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </li>
    `;
  }

  function renderArticle(data) {
    const title = data.title || appState.title;
    const description = data.description || '';
    const heroImg = data.heroImage || null;
    const canonical = data.canonicalTitle || title;
    const wikiUrl = ARTICLE_BASE + encodeURIComponent(canonical.replace(/ /g, '_'));
    const isFav = isFavorite(appState.title);

    const { leadHtml, sectionsHtml } = renderArticleBody(data.html, title);

    const heroHtml = heroImg
      ? `<div class="article-hero"><img src="${heroImg}" alt="" loading="eager" /></div>`
      : '';

    const relatedHtml = renderRelatedArticles(appState.title);

    els.articleView.innerHTML = `
      ${heroHtml}
      <header class="article-header">
        <h1 class="article-title">${title}</h1>
        ${description ? `<p class="article-description">${escapeHtml(description)}</p>` : ''}
      </header>

      <div class="article-meta">
        <span class="meta-dot" aria-hidden="true"></span>
        <span>FR.WIKIPEDIA · CC BY-SA</span>
        <span style="margin-left:auto"><a href="${wikiUrl}" target="_blank" rel="noopener">Source ↗</a></span>
      </div>

      <div class="article-actions">
        <button class="action-btn ${isFav ? 'is-active' : ''}" type="button" data-action="fav" aria-pressed="${isFav}">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" ${isFav ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2"'}>
            <path d="M12 21s-7-4.35-9.5-9C.5 7 4 4 7 4c2 0 3.5 1 5 3 1.5-2 3-3 5-3 3 0 6.5 3 4.5 8-2.5 4.65-9.5 9-9.5 9z"/>
          </svg>
          <span>${isFav ? 'Favori ✓' : 'Favori'}</span>
        </button>
        <button class="action-btn" type="button" data-action="share">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
            <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>
          </svg>
          <span>Partager</span>
        </button>
        <button class="action-btn" type="button" data-action="open">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 4h6v6M10 14 20 4M19 13v6H5V5h6"/>
          </svg>
          <span>Wikipédia</span>
        </button>
      </div>

      ${leadHtml ? `<div class="article-body">${leadHtml}</div>` : ''}
      ${sectionsHtml}
      ${relatedHtml}

      <footer class="article-footer">
        Article complet sur <a href="${wikiUrl}" target="_blank" rel="noopener">fr.wikipedia.org</a>
      </footer>
    `;
  }

  // ============================================================
  //  ROUTING / NAVIGATION
  // ============================================================
  function showView(name) {
    els.homeView.hidden     = name !== 'home';
    els.searchView.hidden   = name !== 'search';
    els.categoryView.hidden = name !== 'category';
    els.articleView.hidden  = name !== 'article';
    els.backBtn.hidden      = name === 'home';
    // Show/hide reading progress only on article
    if (els.readingProgress) {
      els.readingProgress.classList.toggle('active', name === 'article');
      if (name !== 'article') els.readingProgress.style.width = '0%';
    }
  }

  function navigate(state, opts = {}) {
    appState = state;
    const replace = opts.replace === true;
    let url;

    if (state.view === 'article') {
      url = '#' + encodeURIComponent(state.title);
    } else if (state.view === 'search') {
      url = '#search/' + encodeURIComponent(state.query || '');
    } else if (state.view === 'category') {
      url = '#cat/' + encodeURIComponent(state.categoryId) + '/' + encodeURIComponent(state.subId);
    } else {
      // home: clean URL of any hash
      url = location.pathname + location.search;
    }

    if (replace) history.replaceState(state, '', url);
    else         history.pushState(state, '', url);

    closeSuggestions();
    handleState(state);
  }

  function parseHash() {
    const raw = location.hash.replace(/^#/, '');
    if (!raw) return { view: 'home' };
    if (raw.startsWith('search/')) {
      return { view: 'search', query: decodeURIComponent(raw.slice('search/'.length)) };
    }
    if (raw.startsWith('cat/')) {
      const parts = raw.slice('cat/'.length).split('/');
      return { view: 'category', categoryId: decodeURIComponent(parts[0] || ''), subId: decodeURIComponent(parts[1] || '') };
    }
    return { view: 'article', title: decodeURIComponent(raw) };
  }

  async function handleState(state) {
    if (state.view === 'home') {
      showView('home');
      els.searchInput.value = '';
      els.clearBtn.hidden = true;
      // Refresh favorites/history (they may have changed)
      renderFavorites();
      renderHistory();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    if (state.view === 'search') {
      showView('search');
      els.searchInput.value = state.query || '';
      els.clearBtn.hidden = !els.searchInput.value;
      window.scrollTo({ top: 0, behavior: 'auto' });
      await runFullSearch(state.query);
      return;
    }

    if (state.view === 'category') {
      showView('category');
      window.scrollTo({ top: 0, behavior: 'auto' });
      await renderCategoryView(state.categoryId, state.subId);
      return;
    }

    if (state.view === 'article') {
      showView('article');
      els.articleView.innerHTML = '';
      window.scrollTo({ top: 0, behavior: 'auto' });
      await loadArticle(state.title);
      addToHistory(state.title);
      return;
    }
  }

  function goHome() { navigate({ view: 'home' }); }
  function goBack() {
    if (history.length > 1) history.back();
    else goHome();
  }

  // ============================================================
  //  ACTIONS: search, suggestions, article load
  // ============================================================
  const debouncedSuggest = debounce(runSuggest, 180);

  async function runSuggest() {
    const q = els.searchInput.value.trim();
    if (q.length < 2) { closeSuggestions(); return; }
    if (suggestController) suggestController.abort();
    suggestController = new AbortController();
    try {
      const items = await apiPrefixSearch(q, suggestController.signal);
      if (els.searchInput.value.trim() !== q) return;
      renderSuggestions(items);
    } catch (e) {
      if (e.name !== 'AbortError') closeSuggestions();
    }
  }

  function closeSuggestions() {
    els.suggestions.hidden = true;
    els.searchInput.setAttribute('aria-expanded', 'false');
    kbdActiveIndex = -1;
  }

  async function runFullSearch(query) {
    showLoader();
    try {
      const results = await apiFullSearch(query);
      renderSearchResults(results, query);
      hideError();
    } catch (e) {
      if (e.name !== 'AbortError') showError("Impossible d'effectuer la recherche.");
    } finally {
      hideLoader();
    }
  }

  async function loadArticle(title) {
    if (articleController) articleController.abort();
    articleController = new AbortController();
    showLoader();
    try {
      const data = await apiGetArticle(title, articleController.signal);
      renderArticle(data);
      hideError();
    } catch (e) {
      if (e.name === 'AbortError') return;
      showError(e.message || "Impossible de charger l'article.");
      els.articleView.innerHTML = '';
    } finally {
      hideLoader();
    }
  }

  function showLoader() { els.loader.hidden = false; }
  function hideLoader() { els.loader.hidden = true; }
  function showError(msg) { els.errorBanner.hidden = false; els.errorBanner.textContent = msg; }
  function hideError() { els.errorBanner.hidden = true; }

  // ============================================================
  //  ARTICLE ACTIONS (favorite, share)
  // ============================================================
  async function shareCurrent() {
    const title = appState.title || 'Formula 1 Wiki';
    const url = location.href;
    const data = { title: 'F1 Wiki — ' + title, text: title, url };
    if (navigator.share) {
      try { await navigator.share(data); }
      catch (e) { if (e.name !== 'AbortError') copyLink(url); }
    } else {
      copyLink(url);
    }
  }

  async function copyLink(url) {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Lien copié 🔗');
    } catch {
      showToast('Impossible de copier');
    }
  }

  function pickRandomTitle() {
    let t;
    do { t = ALL_F1_TITLES[Math.floor(Math.random() * ALL_F1_TITLES.length)]; }
    while (t === appState.title && ALL_F1_TITLES.length > 1);
    return t;
  }

  // ============================================================
  //  KEYBOARD NAV (suggestions)
  // ============================================================
  function moveKbdActive(delta) {
    const items = els.suggestions.querySelectorAll('.suggestion-item');
    if (!items.length) return;
    items.forEach(it => it.classList.remove('kbd-active'));
    if (kbdActiveIndex < 0) {
      // First press: down -> first item, up -> last item
      kbdActiveIndex = delta > 0 ? 0 : items.length - 1;
    } else {
      kbdActiveIndex = (kbdActiveIndex + delta + items.length) % items.length;
    }
    items[kbdActiveIndex].classList.add('kbd-active');
    items[kbdActiveIndex].scrollIntoView({ block: 'nearest' });
  }

  function activateKbdItem() {
    const items = els.suggestions.querySelectorAll('.suggestion-item');
    if (kbdActiveIndex >= 0 && items[kbdActiveIndex]) {
      const title = items[kbdActiveIndex].dataset.title;
      navigate({ view: 'article', title });
      els.searchInput.blur();
    }
  }

  // ============================================================
  //  READING PROGRESS
  // ============================================================
  function updateReadingProgress() {
    if (appState.view !== 'article' || !els.readingProgress) return;
    const article = els.articleView;
    if (!article) return;
    const rect = article.getBoundingClientRect();
    const articleTop = rect.top + window.scrollY;
    const articleHeight = article.offsetHeight;
    const viewport = window.innerHeight;
    const scrolled = window.scrollY - articleTop;
    const total = Math.max(articleHeight - viewport, 1);
    const progress = Math.max(0, Math.min(scrolled / total, 1));
    els.readingProgress.style.width = (progress * 100).toFixed(1) + '%';
  }

  // ============================================================
  //  EVENTS
  // ============================================================
  function wireEvents() {
    // Header
    els.backBtn.addEventListener('click', goBack);
    els.themeBtn.addEventListener('click', cycleTheme);

    // Search
    els.searchInput.addEventListener('input', () => {
      const v = els.searchInput.value;
      els.clearBtn.hidden = !v;
      if (!v.trim()) closeSuggestions();
      else debouncedSuggest();
    });
    els.searchInput.addEventListener('focus', () => {
      const v = els.searchInput.value.trim();
      if (v.length >= 2) debouncedSuggest();
    });
    els.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        if (els.suggestions.hidden) { debouncedSuggest(); }
        else { e.preventDefault(); moveKbdActive(1); }
      } else if (e.key === 'ArrowUp' && !els.suggestions.hidden) {
        e.preventDefault(); moveKbdActive(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (kbdActiveIndex >= 0 && !els.suggestions.hidden) {
          activateKbdItem();
        } else {
          const q = els.searchInput.value.trim();
          if (q) navigate({ view: 'search', query: q });
          els.searchInput.blur();
        }
      } else if (e.key === 'Escape') {
        if (!els.suggestions.hidden) { closeSuggestions(); }
        else { els.searchInput.value = ''; els.clearBtn.hidden = true; els.searchInput.blur(); }
      }
    });
    els.clearBtn.addEventListener('click', () => {
      els.searchInput.value = '';
      els.clearBtn.hidden = true;
      closeSuggestions();
      els.searchInput.focus();
    });

    // Click outside closes suggestions
    document.addEventListener('click', (e) => {
      if (!els.appHeader.contains(e.target)) closeSuggestions();
    });

    // Suggestions click
    els.suggestions.addEventListener('click', (e) => {
      const btn = e.target.closest('.suggestion-item');
      if (!btn) return;
      navigate({ view: 'article', title: btn.dataset.title });
      els.searchInput.blur();
    });

    // Random article
    els.randomBtn.addEventListener('click', () => {
      const title = pickRandomTitle();
      navigate({ view: 'article', title });
    });

    // Topic / category cards on home
    els.topicsList.addEventListener('click', (e) => {
      const btn = e.target.closest('.category-card');
      if (!btn) return;
      const catId = btn.dataset.cat;
      const cat = F1_DB[catId];
      if (!cat) return;
      navigate({ view: 'category', categoryId: catId, subId: cat.subcategories[0].id });
    });

    // Subcategory tabs
    els.subcatTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.subcat-tab');
      if (!btn) return;
      navigate({ view: 'category', categoryId: btn.dataset.cat, subId: btn.dataset.sub });
    });

    // Entity list -> article
    els.entityList.addEventListener('click', (e) => {
      const btn = e.target.closest('.entity-item');
      if (!btn) return;
      navigate({ view: 'article', title: btn.dataset.title });
    });

    // Generic delegated handlers for cards (popular / favorites / history)
    function delegateCardClick(container) {
      container.addEventListener('click', (e) => {
        // Remove button
        const removeEl = e.target.closest('[data-remove]');
        if (removeEl) {
          e.stopPropagation();
          const title = removeEl.dataset.remove;
          if (container === els.favoritesList) {
            const favs = getFavorites().filter(t => t !== title);
            Storage.set(STORAGE_KEYS.favorites, favs);
            renderFavorites();
            showToast('Retiré des favoris');
          } else if (container === els.historyList) {
            removeFromHistory(title);
          }
          return;
        }
        const btn = e.target.closest('.card-item');
        if (!btn) return;
        navigate({ view: 'article', title: btn.dataset.title });
      });
    }
    delegateCardClick(els.popularList);
    delegateCardClick(els.favoritesList);
    delegateCardClick(els.historyList);

    els.clearFavoritesBtn.addEventListener('click', clearFavorites);
    els.clearHistoryBtn.addEventListener('click', clearHistory);

    // Search results clicks
    els.searchResults.addEventListener('click', (e) => {
      const btn = e.target.closest('.result-item');
      if (!btn) return;
      navigate({ view: 'article', title: btn.dataset.title });
    });

    // Article: handle internal wiki links, related pills, action buttons
    els.articleView.addEventListener('click', (e) => {
      // Internal wiki link
      const link = e.target.closest('a[data-wiki-title]');
      if (link) {
        e.preventDefault();
        navigate({ view: 'article', title: link.dataset.wikiTitle });
        return;
      }
      // Action button
      const action = e.target.closest('[data-action]');
      if (action) {
        const a = action.dataset.action;
        if (a === 'fav') {
          const title = appState.title;
          const isNow = toggleFavorite(title);
          // Update button visually
          action.classList.toggle('is-active', isNow);
          action.setAttribute('aria-pressed', String(isNow));
          const svg = action.querySelector('svg');
          const span = action.querySelector('span');
          if (isNow) {
            svg.setAttribute('fill', 'currentColor');
            svg.removeAttribute('stroke');
            svg.removeAttribute('stroke-width');
            if (span) span.textContent = 'Favori ✓';
          } else {
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', 'currentColor');
            svg.setAttribute('stroke-width', '2');
            if (span) span.textContent = 'Favori';
          }
          renderFavorites();
        } else if (a === 'share') {
          shareCurrent();
        } else if (a === 'open') {
          const title = appState.title;
          if (title) {
            window.open(ARTICLE_BASE + encodeURIComponent(title.replace(/ /g, '_')), '_blank', 'noopener');
          }
        }
      }
    });

    // popstate (back/forward)
    window.addEventListener('popstate', (e) => {
      const state = e.state || parseHash();
      handleState(state);
      appState = state;
    });

    // Scroll: to-top button + reading progress
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const y = window.scrollY;
          els.toTopBtn.hidden = y < 600 || appState.view === 'home';
          updateReadingProgress();
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });

    els.toTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Watch system theme changes when in 'auto' mode
    mediaLight.addEventListener('change', () => {
      const mode = Storage.get(STORAGE_KEYS.theme, 'auto');
      if (mode === 'auto') applyTheme('auto');
    });

    // Keyboard: '/' focuses search
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== els.searchInput) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
        e.preventDefault();
        els.searchInput.focus();
        els.searchInput.select();
      }
    });
  }

  // ============================================================
  //  INIT
  // ============================================================
  function cacheEls() {
    els.appHeader        = $('#appHeader');
    els.backBtn          = $('#backBtn');
    els.themeBtn         = $('#themeBtn');
    els.searchInput      = $('#searchInput');
    els.clearBtn         = $('#clearBtn');
    els.suggestions      = $('#suggestions');
    els.homeView         = $('#homeView');
    els.searchView       = $('#searchView');
    els.categoryView     = $('#categoryView');
    els.articleView      = $('#articleView');
    els.popularList      = $('#popularList');
    els.topicsList       = $('#topicsList');
    els.favoritesBlock   = $('#favoritesBlock');
    els.favoritesList    = $('#favoritesList');
    els.historyBlock     = $('#historyBlock');
    els.historyList      = $('#historyList');
    els.clearFavoritesBtn= $('#clearFavoritesBtn');
    els.clearHistoryBtn  = $('#clearHistoryBtn');
    els.randomBtn        = $('#randomBtn');
    els.resultsHeading   = $('#resultsHeading');
    els.searchResults    = $('#searchResults');
    els.emptyState       = $('#emptyState');
    els.categoryEyebrow  = $('#categoryEyebrow');
    els.categoryTitle    = $('#categoryTitle');
    els.categoryCount    = $('#categoryCount');
    els.subcatTabs       = $('#subcatTabs');
    els.entityList       = $('#entityList');
    els.loader           = $('#loader');
    els.errorBanner      = $('#errorBanner');
    els.toast            = $('#toast');
    els.toTopBtn         = $('#toTopBtn');
    els.readingProgress  = $('#readingProgress');
  }

  function init() {
    cacheEls();
    applyTheme(Storage.get(STORAGE_KEYS.theme, 'auto'));
    renderTopics();
    renderFavorites();
    renderHistory();
    loadPopular();
    wireEvents();

    // Initial state
    const initState = parseHash();
    history.replaceState(initState, '', location.href);
    appState = initState;
    handleState(initState);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
