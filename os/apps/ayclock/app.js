/* ==========================================================
   AYPONA CLOCK — application logic
   ========================================================== */
(() => {
'use strict';

/* ---------- Constants ---------- */
const STORAGE_KEY = 'aypona-clock-v1';

const DAYS_FR    = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const DAYS_LONG  = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
const MONTHS_FR  = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

/* World cities (curated) */
const CITIES = [
  { name: 'Paris',         tz: 'Europe/Paris',        country: 'France' },
  { name: 'Londres',       tz: 'Europe/London',       country: 'Royaume-Uni' },
  { name: 'New York',      tz: 'America/New_York',    country: 'États-Unis' },
  { name: 'Los Angeles',   tz: 'America/Los_Angeles', country: 'États-Unis' },
  { name: 'Tokyo',         tz: 'Asia/Tokyo',          country: 'Japon' },
  { name: 'Sydney',        tz: 'Australia/Sydney',    country: 'Australie' },
  { name: 'Dubaï',         tz: 'Asia/Dubai',          country: 'Émirats' },
  { name: 'Berlin',        tz: 'Europe/Berlin',       country: 'Allemagne' },
  { name: 'Madrid',        tz: 'Europe/Madrid',       country: 'Espagne' },
  { name: 'Rome',          tz: 'Europe/Rome',         country: 'Italie' },
  { name: 'Moscou',        tz: 'Europe/Moscow',       country: 'Russie' },
  { name: 'Pékin',         tz: 'Asia/Shanghai',       country: 'Chine' },
  { name: 'Hong Kong',     tz: 'Asia/Hong_Kong',      country: 'Chine' },
  { name: 'Singapour',     tz: 'Asia/Singapore',      country: 'Singapour' },
  { name: 'Bangkok',       tz: 'Asia/Bangkok',        country: 'Thaïlande' },
  { name: 'Mumbai',        tz: 'Asia/Kolkata',        country: 'Inde' },
  { name: 'Istanbul',      tz: 'Europe/Istanbul',     country: 'Turquie' },
  { name: 'Le Caire',      tz: 'Africa/Cairo',        country: 'Égypte' },
  { name: 'Casablanca',    tz: 'Africa/Casablanca',   country: 'Maroc' },
  { name: 'Johannesburg',  tz: 'Africa/Johannesburg', country: 'Afrique du Sud' },
  { name: 'São Paulo',     tz: 'America/Sao_Paulo',   country: 'Brésil' },
  { name: 'Mexico',        tz: 'America/Mexico_City', country: 'Mexique' },
  { name: 'Toronto',       tz: 'America/Toronto',     country: 'Canada' },
  { name: 'Vancouver',     tz: 'America/Vancouver',   country: 'Canada' },
  { name: 'Chicago',       tz: 'America/Chicago',     country: 'États-Unis' },
  { name: 'Buenos Aires',  tz: 'America/Argentina/Buenos_Aires', country: 'Argentine' },
  { name: 'Bruxelles',     tz: 'Europe/Brussels',     country: 'Belgique' },
  { name: 'Amsterdam',     tz: 'Europe/Amsterdam',    country: 'Pays-Bas' },
  { name: 'Lisbonne',      tz: 'Europe/Lisbon',       country: 'Portugal' },
  { name: 'Athènes',       tz: 'Europe/Athens',       country: 'Grèce' },
  { name: 'Stockholm',     tz: 'Europe/Stockholm',    country: 'Suède' },
  { name: 'Oslo',          tz: 'Europe/Oslo',         country: 'Norvège' },
  { name: 'Helsinki',      tz: 'Europe/Helsinki',     country: 'Finlande' },
  { name: 'Reykjavik',     tz: 'Atlantic/Reykjavik',  country: 'Islande' },
  { name: 'Honolulu',      tz: 'Pacific/Honolulu',    country: 'Hawaï' },
  { name: 'Auckland',      tz: 'Pacific/Auckland',    country: 'Nouvelle-Zélande' },
];

/* ---------- State ---------- */
const defaults = {
  theme: 'dark',
  accent: 'aypona',
  format24: false,
  haptic: true,
  cities: [],          // array of tz strings
  alarms: [],          // [{id, hour, min, name, days:[0..6], sound, on}]
  stats: { focus: 0, focusSec: 0, timer: 0, stopwatch: 0, alarmsTriggered: 0 },
};

let state = loadState();

function loadState () {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(defaults);
    const parsed = JSON.parse(raw);
    return Object.assign(structuredClone(defaults), parsed);
  } catch { return structuredClone(defaults); }
}
function saveState () {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

/* ---------- Helpers ---------- */
const $  = (q, root = document) => root.querySelector(q);
const $$ = (q, root = document) => [...root.querySelectorAll(q)];
const pad = (n, len = 2) => String(n).padStart(len, '0');

function haptic (el) {
  if (!state.haptic || !el) return;
  el.classList.remove('haptic'); void el.offsetWidth;
  el.classList.add('haptic');
  if (navigator.vibrate) { try { navigator.vibrate(8); } catch {} }
}

function toast (msg, ms = 1400) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), ms);
}

/* Format a Date (or current) in a target timezone, returning {h,m,s,date} */
function timeIn (tz, date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hour12: false,
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short'
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map(p => [p.type, p.value]));
  return {
    h: +parts.hour, m: +parts.minute, s: +parts.second,
    weekday: parts.weekday, day: +parts.day, month: +parts.month, year: +parts.year
  };
}

function formatHM (h, m) {
  if (state.format24) return `${pad(h)}:${pad(m)}`;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${pad(m)} ${ampm}`;
}

/* Get day-offset label (Aujourd'hui / Demain / Hier) */
function dayLabel (tz) {
  const local = new Date();
  const here  = timeIn(Intl.DateTimeFormat().resolvedOptions().timeZone, local);
  const there = timeIn(tz, local);
  const a = here.year * 10000 + here.month * 100 + here.day;
  const b = there.year * 10000 + there.month * 100 + there.day;
  if (b > a) return 'Demain';
  if (b < a) return 'Hier';
  return "Aujourd'hui";
}

/* ============================================================
   AUDIO ENGINE — Web Audio for ambient & cue sounds
============================================================ */
const Audio = (() => {
  let ctx, master, ambientNode = null, ambientGain = null;
  let activeAmb = 'off';

  function ensureCtx () {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /* Generate a 4-second buffer of noise (white/pink) */
  function noiseBuffer (kind = 'white', seconds = 4) {
    const c = ensureCtx();
    const len = c.sampleRate * seconds;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    if (kind === 'white') {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } else { // pink-ish (Voss-McCartney lite)
      let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886*b0 + w*0.0555179;
        b1 = 0.99332*b1 + w*0.0750759;
        b2 = 0.96900*b2 + w*0.1538520;
        b3 = 0.86650*b3 + w*0.3104856;
        b4 = 0.55000*b4 + w*0.5329522;
        b5 = -0.7616*b5 - w*0.0168980;
        data[i] = (b0+b1+b2+b3+b4+b5+b6+w*0.5362) * 0.11;
        b6 = w*0.115926;
      }
    }
    return buf;
  }

  function playAmbient (kind) {
    stopAmbient();
    if (kind === 'off') { activeAmb = 'off'; return; }
    const c = ensureCtx();
    const src = c.createBufferSource();
    src.loop = true;

    const gain = c.createGain(); gain.gain.value = 0;
    ambientGain = gain;

    if (kind === 'white') {
      src.buffer = noiseBuffer('white');
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000;
      src.connect(lp).connect(gain).connect(master);
      gain.gain.linearRampToValueAtTime(0.45, c.currentTime + 0.6);
    } else if (kind === 'rain') {
      src.buffer = noiseBuffer('white');
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass';  lp.frequency.value = 8000;
      src.connect(hp).connect(lp).connect(gain).connect(master);
      gain.gain.linearRampToValueAtTime(0.5, c.currentTime + 0.6);
    } else if (kind === 'cafe') {
      src.buffer = noiseBuffer('pink');
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      const peak = c.createBiquadFilter(); peak.type = 'peaking'; peak.frequency.value = 600; peak.gain.value = 4;
      src.connect(lp).connect(peak).connect(gain).connect(master);
      gain.gain.linearRampToValueAtTime(0.55, c.currentTime + 0.6);
      // schedule clinks
      cafeClinks(c);
    }
    src.start();
    ambientNode = src;
    activeAmb = kind;
  }
  function stopAmbient () {
    if (ambientGain && ctx) {
      try {
        ambientGain.gain.cancelScheduledValues(ctx.currentTime);
        ambientGain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
      } catch {}
    }
    if (ambientNode) {
      try { ambientNode.stop(ctx.currentTime + 0.5); } catch {}
      ambientNode = null;
    }
    if (cafeClinkTimer) { clearTimeout(cafeClinkTimer); cafeClinkTimer = null; }
    activeAmb = 'off';
  }

  let cafeClinkTimer = null;
  function cafeClinks (c) {
    const next = 4000 + Math.random() * 8000;
    cafeClinkTimer = setTimeout(() => {
      if (activeAmb !== 'cafe') return;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.value = 1200 + Math.random() * 1400;
      const g = c.createGain(); g.gain.value = 0;
      o.connect(g).connect(master);
      o.start();
      g.gain.linearRampToValueAtTime(0.06, c.currentTime + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.25);
      o.stop(c.currentTime + 0.3);
      cafeClinks(c);
    }, next);
  }

  /* Beep / chime / bell */
  function cue (kind = 'chime') {
    const c = ensureCtx();
    const t0 = c.currentTime;
    const notes = {
      chime: [880, 1175, 1568],
      beep:  [1000],
      bell:  [660, 990, 1320, 1980],
    }[kind] || [880];
    notes.forEach((freq, i) => {
      const o = c.createOscillator(); o.type = (kind === 'beep') ? 'square' : 'triangle';
      o.frequency.value = freq;
      const g = c.createGain(); g.gain.value = 0;
      o.connect(g).connect(master);
      const start = t0 + i * 0.18;
      o.start(start);
      g.gain.linearRampToValueAtTime(0.25, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
      o.stop(start + 0.8);
    });
  }

  return { playAmbient, stopAmbient, cue, get active () { return activeAmb; } };
})();

/* ============================================================
   SETTINGS / THEME
============================================================ */
function applyTheme () {
  let theme = state.theme;
  if (theme === 'auto') {
    theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
}
function applyAccent () {
  const map = {
    aypona: ['#E3001B', 'rgba(227,0,27,0.18)'],
    teal:   ['#00B4A6', 'rgba(0,180,166,0.20)'],
    blue:   ['#0A84FF', 'rgba(10,132,255,0.20)'],
    purple: ['#BF5AF2', 'rgba(191,90,242,0.20)'],
    orange: ['#FF9F0A', 'rgba(255,159,10,0.20)'],
    green:  ['#30D158', 'rgba(48,209,88,0.20)'],
  };
  const [c, soft] = map[state.accent] || map.aypona;
  document.documentElement.style.setProperty('--accent', c);
  document.documentElement.style.setProperty('--accent-soft', soft);
}

function setupSettings () {
  // Open/close
  $('#openSettings').addEventListener('click', () => openSheet('#settingsSheet', '#settingsBackdrop'));
  $('#closeSettings').addEventListener('click', () => closeSheet('#settingsSheet', '#settingsBackdrop'));
  $('#settingsBackdrop').addEventListener('click', () => closeSheet('#settingsSheet', '#settingsBackdrop'));

  // Theme segmented
  $$('.seg-control[data-bind="theme"] button').forEach(b => {
    if (b.dataset.value === state.theme) b.classList.add('active'); else b.classList.remove('active');
    b.addEventListener('click', () => {
      $$('.seg-control[data-bind="theme"] button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.theme = b.dataset.value; saveState(); applyTheme(); haptic(b);
    });
  });

  // Accent
  const grid = $('#accentGrid');
  $$('button', grid).forEach(b => {
    if (b.dataset.accent === state.accent) b.classList.add('active');
    b.addEventListener('click', () => {
      $$('button', grid).forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.accent = b.dataset.accent; saveState(); applyAccent(); haptic(b);
    });
  });

  // Format 24
  const f24 = $('#format24'); f24.checked = state.format24;
  f24.addEventListener('change', () => { state.format24 = f24.checked; saveState(); Clock.refreshAll(); Alarms.render(); });

  // Haptic
  const hap = $('#hapticToggle'); hap.checked = state.haptic;
  hap.addEventListener('change', () => { state.haptic = hap.checked; saveState(); });

  // Reset stats
  $('#resetStats').addEventListener('click', () => {
    if (!confirm('Réinitialiser toutes les statistiques ?')) return;
    state.stats = structuredClone(defaults.stats); saveState(); refreshStats(); toast('Statistiques réinitialisées');
  });

  refreshStats();
}

function refreshStats () {
  $('#statFocus').textContent  = state.stats.focus;
  $('#statTimer').textContent  = state.stats.timer;
  $('#statStop').textContent   = state.stats.stopwatch;
  $('#statAlarms').textContent = state.stats.alarmsTriggered;
  const sec = state.stats.focusSec;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  $('#statFocusTime').textContent = `${h} h ${m} min`;
}

function openSheet (sheet, backdrop) {
  $(sheet).classList.add('open');
  $(backdrop).classList.add('open');
  $(sheet).setAttribute('aria-hidden', 'false');
}
function closeSheet (sheet, backdrop) {
  $(sheet).classList.remove('open');
  $(backdrop).classList.remove('open');
  $(sheet).setAttribute('aria-hidden', 'true');
}

/* ============================================================
   TAB NAVIGATION
============================================================ */
function setupTabs () {
  $$('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.target;
      $$('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      $$('.view').forEach(v => {
        if (v.dataset.view === target) {
          v.hidden = false;
          // re-trigger animation
          v.style.animation = 'none'; void v.offsetWidth; v.style.animation = '';
        } else {
          v.hidden = true;
        }
      });
      haptic(tab);
    });
  });
}

/* ============================================================
   CLOCK — hero + world cities
============================================================ */
const Clock = (() => {
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let timer = null;

  function paint () {
    const now = new Date();
    const t = timeIn(localTz, now);
    $('#bigTime').textContent = formatHM(t.h, t.m);
    $('#bigDate').textContent = `${DAYS_LONG[now.getDay()]} ${t.day} ${MONTHS_FR[t.month - 1].toLowerCase()}`;
    $('#bigPlace').textContent = localTz.replace(/_/g, ' ').replace(/\//g, ' · ');

    // Cities
    const list = $('#cityList');
    list.innerHTML = '';
    if (state.cities.length === 0) {
      list.innerHTML = `<li style="justify-content:center;color:var(--text-3);font-size:14px;padding:18px;">Aucune ville. Touchez + pour en ajouter.</li>`;
      return;
    }
    state.cities.forEach(tz => {
      const meta = CITIES.find(c => c.tz === tz) || { name: tz.split('/').pop().replace(/_/g, ' '), country: '' };
      const t = timeIn(tz, now);
      const li = document.createElement('li');
      li.innerHTML = `
        <div>
          <div class="city-name">${meta.name}</div>
          <div class="city-meta">${dayLabel(tz)}${meta.country ? ' · ' + meta.country : ''}</div>
        </div>
        <div style="display:flex;align-items:center;">
          <div class="city-time">${formatHM(t.h, t.m)}</div>
          <button class="city-rm" aria-label="Retirer ${meta.name}">×</button>
        </div>`;
      li.querySelector('.city-rm').addEventListener('click', e => {
        e.stopPropagation();
        state.cities = state.cities.filter(x => x !== tz);
        saveState(); paint();
      });
      list.appendChild(li);
    });
  }

  function setupAdd () {
    const addBtn   = $('#addCity');
    const wrapper  = $('#cityAdd');
    const input    = $('#cityInput');
    const sugg     = $('#citySuggestions');

    function renderSugg () {
      const q = input.value.trim().toLowerCase();
      const list = CITIES
        .filter(c => !state.cities.includes(c.tz))
        .filter(c => !q || c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q))
        .slice(0, 12);
      sugg.innerHTML = '';
      list.forEach(c => {
        const li = document.createElement('li');
        li.innerHTML = `<span>${c.name}<br><small>${c.country}</small></span>`;
        li.addEventListener('click', () => {
          state.cities.push(c.tz); saveState();
          input.value = ''; wrapper.hidden = true;
          paint(); haptic(li);
        });
        sugg.appendChild(li);
      });
    }

    addBtn.addEventListener('click', () => {
      wrapper.hidden = !wrapper.hidden;
      if (!wrapper.hidden) { input.focus(); renderSugg(); }
      haptic(addBtn);
    });
    input.addEventListener('input', renderSugg);
  }

  return {
    init () {
      paint();
      timer = setInterval(paint, 1000);
      setupAdd();
    },
    refreshAll: paint
  };
})();

/* ============================================================
   ALARMS
============================================================ */
const Alarms = (() => {
  let editing = null;
  let triggered = new Set(); // ids triggered this minute

  function nextOccurrenceLabel (a) {
    if (!a.days || a.days.length === 0) return 'Une fois';
    if (a.days.length === 7) return 'Tous les jours';
    if (a.days.length === 5 && [1,2,3,4,5].every(d => a.days.includes(d))) return 'Jours de semaine';
    if (a.days.length === 2 && [0,6].every(d => a.days.includes(d))) return 'Week-end';
    return a.days.sort().map(d => DAYS_FR[d]).join(' · ');
  }

  function render () {
    const list = $('#alarmList');
    const empty = $('#alarmEmpty');
    list.innerHTML = '';
    if (state.alarms.length === 0) {
      empty.style.display = 'flex'; list.style.display = 'none'; return;
    }
    empty.style.display = 'none'; list.style.display = '';

    state.alarms.forEach(a => {
      const li = document.createElement('li');
      if (!a.on) li.classList.add('off');
      li.innerHTML = `
        <div>
          <div class="a-time">${formatHM(a.hour, a.min)}</div>
          <div class="a-meta">${a.name || 'Alarme'} · ${nextOccurrenceLabel(a)}</div>
        </div>
        <label class="ios-switch">
          <input type="checkbox" ${a.on ? 'checked' : ''} />
          <span class="track"><span class="thumb"></span></span>
        </label>`;
      const sw = li.querySelector('.ios-switch');
      sw.addEventListener('click', e => e.stopPropagation());
      li.querySelector('input').addEventListener('change', e => {
        a.on = e.target.checked;
        li.classList.toggle('off', !a.on);
        saveState();
      });
      li.addEventListener('click', () => openEditor(a));
      list.appendChild(li);
    });
  }

  function openEditor (alarm) {
    editing = alarm;
    const isNew = !alarm;
    $('#alarmSheetTitle').textContent = isNew ? 'Nouvelle alarme' : 'Modifier l\'alarme';
    $('#alarmDelete').hidden = isNew;

    const a = alarm || { hour: 7, min: 0, name: '', days: [], sound: 'chime', on: true };
    $('#alarmHour').value   = pad(a.hour);
    $('#alarmMinute').value = pad(a.min);
    $('#alarmName').value   = a.name || '';

    $$('#alarmDays button').forEach(b => {
      b.classList.toggle('active', a.days.includes(+b.dataset.day));
    });
    $$('#alarmSound button').forEach(b => {
      b.classList.toggle('active', b.dataset.value === a.sound);
    });
    openSheet('#alarmSheet', '#alarmBackdrop');
  }

  function setupEditor () {
    $('#addAlarm').addEventListener('click', () => openEditor(null));

    $('#alarmCancel').addEventListener('click', () => closeSheet('#alarmSheet', '#alarmBackdrop'));
    $('#alarmBackdrop').addEventListener('click', () => closeSheet('#alarmSheet', '#alarmBackdrop'));

    $$('#alarmDays button').forEach(b => {
      b.addEventListener('click', () => { b.classList.toggle('active'); haptic(b); });
    });
    $$('#alarmSound button').forEach(b => {
      b.addEventListener('click', () => {
        $$('#alarmSound button').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        Audio.cue(b.dataset.value);
        haptic(b);
      });
    });

    $('#alarmSave').addEventListener('click', () => {
      const hour = Math.max(0, Math.min(23, +$('#alarmHour').value || 0));
      const min  = Math.max(0, Math.min(59, +$('#alarmMinute').value || 0));
      const name = $('#alarmName').value.trim();
      const days = $$('#alarmDays button.active').map(b => +b.dataset.day);
      const sound = $('#alarmSound button.active')?.dataset.value || 'chime';

      if (editing) {
        Object.assign(editing, { hour, min, name, days, sound });
      } else {
        state.alarms.push({ id: crypto.randomUUID(), hour, min, name, days, sound, on: true });
      }
      // sort by time
      state.alarms.sort((a, b) => a.hour * 60 + a.min - (b.hour * 60 + b.min));
      saveState(); render(); closeSheet('#alarmSheet', '#alarmBackdrop'); editing = null;
    });

    $('#alarmDelete').addEventListener('click', () => {
      if (!editing) return;
      if (!confirm('Supprimer cette alarme ?')) return;
      state.alarms = state.alarms.filter(x => x.id !== editing.id);
      saveState(); render(); closeSheet('#alarmSheet', '#alarmBackdrop'); editing = null;
    });

    // Notifications permission (best effort)
    if ('Notification' in window && Notification.permission === 'default') {
      // ask only when first alarm is created
      $('#alarmSave').addEventListener('click', () => {
        if (Notification.permission === 'default') Notification.requestPermission();
      }, { once: true });
    }
  }

  function trigger (a) {
    state.stats.alarmsTriggered++; saveState(); refreshStats();
    Audio.cue(a.sound || 'chime');
    setTimeout(() => Audio.cue(a.sound || 'chime'), 1000);
    setTimeout(() => Audio.cue(a.sound || 'chime'), 2000);
    toast(`⏰ ${a.name || 'Alarme'} — ${formatHM(a.hour, a.min)}`, 4000);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Aypona Clock', { body: `${a.name || 'Alarme'} · ${formatHM(a.hour, a.min)}`, silent: false }); } catch {}
    }
    if (navigator.vibrate) { try { navigator.vibrate([200, 100, 200, 100, 200]); } catch {} }

    // disable single-shot alarms
    if (!a.days || a.days.length === 0) { a.on = false; saveState(); render(); }
  }

  function tick () {
    const now = new Date();
    const key = `${now.getHours()}:${now.getMinutes()}`;
    const dow = now.getDay();
    state.alarms.forEach(a => {
      if (!a.on) return;
      if (a.hour !== now.getHours() || a.min !== now.getMinutes()) return;
      if (a.days && a.days.length > 0 && !a.days.includes(dow)) return;
      const tag = `${a.id}@${key}@${now.toDateString()}`;
      if (triggered.has(tag)) return;
      triggered.add(tag);
      trigger(a);
    });
    // cleanup stale tags every minute
    if (now.getSeconds() === 0) triggered.clear();
  }

  return {
    init () {
      render(); setupEditor();
      setInterval(tick, 1000);
    },
    render
  };
})();

/* ============================================================
   STOPWATCH
============================================================ */
const Stopwatch = (() => {
  let startedAt = 0, elapsed = 0;
  let raf = null, running = false;
  let laps = [];

  function fmt (ms) {
    const cs = Math.floor((ms % 1000) / 10);
    const totalS = Math.floor(ms / 1000);
    const m = Math.floor(totalS / 60), s = totalS % 60;
    if (m >= 60) {
      const h = Math.floor(m / 60), mm = m % 60;
      return [`${pad(h)}:${pad(mm)}:${pad(s)}`, pad(cs)];
    }
    return [`${pad(m)}:${pad(s)}`, pad(cs)];
  }

  function paint () {
    const now = running ? Date.now() : startedAt;
    const ms = elapsed + (running ? (now - startedAt) : 0);
    const [main, csec] = fmt(ms);
    $('#swMain').firstChild.textContent = main + '.';
    $('#swMs').textContent = csec;
    if (running) raf = requestAnimationFrame(paint);
  }

  function start () {
    if (!running) { state.stats.stopwatch++; saveState(); refreshStats(); }
    running = true; startedAt = Date.now();
    $('#swStart').textContent = 'Arrêter';
    $('#swStart').classList.remove('round-btn--green'); $('#swStart').classList.add('round-btn--red');
    $('#swLap').disabled = false; $('#swLap').textContent = 'Tour';
    paint();
  }
  function stop () {
    running = false;
    cancelAnimationFrame(raf);
    elapsed += Date.now() - startedAt;
    $('#swStart').textContent = 'Reprendre';
    $('#swStart').classList.remove('round-btn--red'); $('#swStart').classList.add('round-btn--green');
    $('#swLap').textContent = 'Réinit.';
  }
  function reset () {
    running = false; cancelAnimationFrame(raf);
    elapsed = 0; startedAt = 0; laps = [];
    $('#swMain').firstChild.textContent = '00:00.';
    $('#swMs').textContent = '00';
    $('#swStart').textContent = 'Démarrer';
    $('#swStart').classList.remove('round-btn--red'); $('#swStart').classList.add('round-btn--green');
    $('#swLap').disabled = true; $('#swLap').textContent = 'Tour';
    $('#lapList').innerHTML = '';
  }

  function lapOrReset () {
    if (running) {
      const totalMs = elapsed + (Date.now() - startedAt);
      const last = laps.length ? laps[laps.length - 1].cum : 0;
      const lapMs = totalMs - last;
      laps.push({ cum: totalMs, lap: lapMs });
      renderLaps();
    } else {
      reset();
    }
  }

  function renderLaps () {
    const ul = $('#lapList');
    ul.innerHTML = '';
    if (laps.length === 0) return;
    const lapTimes = laps.map(l => l.lap);
    const minL = Math.min(...lapTimes), maxL = Math.max(...lapTimes);
    [...laps].reverse().forEach((l, i) => {
      const idx = laps.length - i;
      const li = document.createElement('li');
      if (laps.length > 1) {
        if (l.lap === minL) li.classList.add('fastest');
        else if (l.lap === maxL) li.classList.add('slowest');
      }
      const [main, cs] = fmt(l.lap);
      li.innerHTML = `<span class="lap-num">Tour ${idx}</span><span>${main}.${cs}</span>`;
      ul.appendChild(li);
    });
  }

  return {
    init () {
      $('#swStart').addEventListener('click', () => {
        if (running) stop(); else start();
        haptic($('#swStart'));
      });
      $('#swLap').addEventListener('click', () => { lapOrReset(); haptic($('#swLap')); });
    }
  };
})();

/* ============================================================
   TIMER — wheel pickers + ring
============================================================ */
const Timer = (() => {
  const RING_C = 2 * Math.PI * 100; // r=100
  const wheelData = { h: 24, m: 60, s: 60 };
  const wheelValue = { h: 0, m: 5, s: 0 };

  let totalSec = 0, remainSec = 0;
  let interval = null, paused = false, endAt = 0;

  /* Wheel picker setup */
  function buildWheels () {
    Object.entries(wheelData).forEach(([unit, count]) => {
      const wheel = $(`.wheel[data-unit="${unit}"]`);
      const track = wheel.querySelector('.wheel-track');
      track.innerHTML = '';
      // padding above/below for centering (2 items each side)
      for (let i = -2; i < count + 2; i++) {
        const div = document.createElement('div');
        div.className = 'w-item';
        div.textContent = (i >= 0 && i < count) ? pad(i) : '';
        div.dataset.value = i;
        track.appendChild(div);
      }
      attachWheel(wheel, track, unit, count);
      setWheel(unit, wheelValue[unit]);
    });
  }

  function attachWheel (wheel, track, unit, count) {
    let startY = 0, startOffset = 0, dragging = false, currentOffset = 0;
    const ITEM = 44;

    function update (offset, animated = true) {
      const max = -((count - 1) * ITEM);
      offset = Math.max(max, Math.min(0, offset));
      currentOffset = offset;
      track.style.transition = animated ? 'transform 0.3s var(--ease-spring)' : 'none';
      // Wheel container height = 200, ITEM = 44, with 2 padding items above first real item:
      // item V's top (in track) = (V+2)*44, its center = +22; for center at 100 (mid of 200), translate = -10 - V*44
      track.style.transform = `translateY(${offset - 10}px)`;

      // highlight center
      const idx = Math.round(-offset / ITEM);
      $$('.w-item', track).forEach(el => {
        const v = +el.dataset.value;
        el.classList.remove('center', 'near');
        if (v === idx) el.classList.add('center');
        else if (Math.abs(v - idx) === 1) el.classList.add('near');
      });
      wheelValue[unit] = idx;
    }

    function snap (animated = true) {
      const idx = Math.round(-currentOffset / ITEM);
      update(-idx * ITEM, animated);
    }

    track.addEventListener('touchstart', e => {
      dragging = true; startY = e.touches[0].clientY; startOffset = currentOffset;
      track.style.transition = 'none';
    }, { passive: true });
    track.addEventListener('touchmove', e => {
      if (!dragging) return;
      const dy = e.touches[0].clientY - startY;
      update(startOffset + dy, false);
    }, { passive: true });
    track.addEventListener('touchend', () => { if (dragging) { dragging = false; snap(); haptic(wheel); } });

    // Mouse fallback
    track.addEventListener('mousedown', e => {
      dragging = true; startY = e.clientY; startOffset = currentOffset;
      track.style.transition = 'none'; e.preventDefault();
    });
    window.addEventListener('mousemove', e => {
      if (!dragging) return;
      const dy = e.clientY - startY; update(startOffset + dy, false);
    });
    window.addEventListener('mouseup', () => { if (dragging) { dragging = false; snap(); } });

    // Wheel scroll
    wheel.addEventListener('wheel', e => {
      e.preventDefault();
      update(currentOffset - Math.sign(e.deltaY) * ITEM);
      haptic(wheel);
    }, { passive: false });
  }

  function setWheel (unit, value) {
    const wheel = $(`.wheel[data-unit="${unit}"]`);
    const track = wheel.querySelector('.wheel-track');
    const ITEM = 44;
    const offset = -value * ITEM;
    track.style.transition = 'transform 0.4s var(--ease-spring)';
    track.style.transform = `translateY(${offset - 10}px)`;
    $$('.w-item', track).forEach(el => {
      const v = +el.dataset.value;
      el.classList.remove('center', 'near');
      if (v === value) el.classList.add('center');
      else if (Math.abs(v - value) === 1) el.classList.add('near');
    });
    wheelValue[unit] = value;
  }

  function totalFromWheels () {
    return wheelValue.h * 3600 + wheelValue.m * 60 + wheelValue.s;
  }

  function fmtRemain (s) {
    if (s < 0) s = 0;
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (h > 0) return `${h}:${pad(m)}:${pad(sec)}`;
    return `${pad(m)}:${pad(sec)}`;
  }

  function paintRing () {
    const ring = $('#ringFg');
    const ratio = totalSec ? remainSec / totalSec : 0;
    ring.style.strokeDashoffset = (1 - ratio) * RING_C;
    $('#ringTime').textContent = fmtRemain(remainSec);
  }

  function start () {
    const t = totalFromWheels();
    if (t <= 0) { toast('Choisis une durée'); return; }
    state.stats.timer++; saveState(); refreshStats();
    totalSec = t; remainSec = t;
    paused = false; endAt = Date.now() + t * 1000;
    $('#timerSetup').hidden = true;
    $('#timerRunning').hidden = false;
    paintRing();
    interval = setInterval(tick, 250);
    haptic($('#timerStart'));
  }

  function tick () {
    if (paused) return;
    remainSec = Math.max(0, Math.round((endAt - Date.now()) / 1000));
    paintRing();
    if (remainSec === 0) finish();
  }

  function finish () {
    clearInterval(interval); interval = null;
    Audio.cue('bell');
    setTimeout(() => Audio.cue('bell'), 1000);
    setTimeout(() => Audio.cue('bell'), 2000);
    toast('⏱️ Minuteur terminé', 3500);
    if (navigator.vibrate) { try { navigator.vibrate([300, 120, 300]); } catch {} }
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Aypona Clock', { body: 'Minuteur terminé' }); } catch {}
    }
    setTimeout(cancel, 800);
  }

  function pauseToggle () {
    paused = !paused;
    if (paused) {
      $('#timerPause').textContent = 'Reprendre';
      $('#timerPause').classList.remove('round-btn--orange'); $('#timerPause').classList.add('round-btn--green');
    } else {
      endAt = Date.now() + remainSec * 1000;
      $('#timerPause').textContent = 'Pause';
      $('#timerPause').classList.remove('round-btn--green'); $('#timerPause').classList.add('round-btn--orange');
    }
  }

  function cancel () {
    clearInterval(interval); interval = null;
    $('#timerSetup').hidden = false;
    $('#timerRunning').hidden = true;
    $('#timerPause').textContent = 'Pause';
    $('#timerPause').classList.remove('round-btn--green'); $('#timerPause').classList.add('round-btn--orange');
    paused = false;
  }

  return {
    init () {
      buildWheels();
      $('#timerStart').addEventListener('click', start);
      $('#timerPause').addEventListener('click', () => { pauseToggle(); haptic($('#timerPause')); });
      $('#timerCancel').addEventListener('click', () => { cancel(); haptic($('#timerCancel')); });
      $$('.chip').forEach(c => c.addEventListener('click', () => {
        const total = +c.dataset.secs;
        setWheel('h', Math.floor(total / 3600));
        setWheel('m', Math.floor((total % 3600) / 60));
        setWheel('s', total % 60);
        haptic(c);
      }));
    }
  };
})();

/* ============================================================
   FOCUS — Pomodoro
============================================================ */
const Focus = (() => {
  const RING_C = 2 * Math.PI * 120; // r=120
  const MODES = { work: 25, break: 5, long: 15 };
  let mode = 'work', total = MODES.work * 60, remain = total;
  let interval = null, paused = false, endAt = 0;
  let started = false;

  function paint () {
    const ring = $('#focusRing');
    ring.style.strokeDasharray = RING_C;
    const ratio = total ? remain / total : 0;
    ring.style.strokeDashoffset = (1 - ratio) * RING_C;
    const m = Math.floor(remain / 60), s = remain % 60;
    $('#focusTime').textContent = `${pad(m)}:${pad(s)}`;
  }

  function setMode (m) {
    mode = m; total = MODES[m] * 60; remain = total;
    started = false; paused = false;
    $$('.focus-mode-pill button').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
    $('#focusStart').textContent = 'Démarrer';
    $('#focusSub').textContent = m === 'work' ? 'Concentre-toi sur une seule tâche' :
                                  m === 'break' ? 'Étire-toi · respire' :
                                  'Pause longue, repose-toi';
    $('.focus-stage').classList.remove('running');
    paint();
  }

  function start () {
    if (!started) { state.stats.focus++; saveState(); refreshStats(); started = true; }
    paused = false; endAt = Date.now() + remain * 1000;
    interval = setInterval(tick, 250);
    $('#focusStart').textContent = 'Pause';
    $('#focusSub').textContent = mode === 'work' ? 'Session en cours…' : 'Pause en cours…';
    $('.focus-stage').classList.add('running');
  }

  function pause () {
    paused = true; clearInterval(interval); interval = null;
    $('#focusStart').textContent = 'Reprendre';
    $('.focus-stage').classList.remove('running');
  }

  function tick () {
    if (paused) return;
    const prev = remain;
    remain = Math.max(0, Math.round((endAt - Date.now()) / 1000));
    if (mode === 'work' && prev !== remain) state.stats.focusSec++;
    paint();
    if (remain === 0) finish();
  }

  function finish () {
    clearInterval(interval); interval = null;
    saveState(); refreshStats();
    Audio.cue('chime');
    setTimeout(() => Audio.cue('chime'), 800);
    toast(mode === 'work' ? '🎯 Session terminée — Bravo !' : '✨ Pause terminée');
    if (navigator.vibrate) { try { navigator.vibrate([180, 80, 180]); } catch {} }
    // suggest auto-switch
    setTimeout(() => setMode(mode === 'work' ? 'break' : 'work'), 1400);
  }

  function reset () {
    clearInterval(interval); interval = null;
    started = false; paused = false; remain = total;
    $('#focusStart').textContent = 'Démarrer';
    $('.focus-stage').classList.remove('running');
    paint();
  }

  function setupAmbient () {
    $$('.amb-btn').forEach(b => {
      b.addEventListener('click', () => {
        const k = b.dataset.amb;
        $$('.amb-btn').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        Audio.playAmbient(k);
        haptic(b);
      });
    });
    // default: off button starts active
    $('.amb-btn[data-amb="off"]').classList.add('active');
  }

  return {
    init () {
      $$('.focus-mode-pill button').forEach(b => {
        b.addEventListener('click', () => { setMode(b.dataset.mode); haptic(b); });
      });
      $('#focusStart').addEventListener('click', () => {
        if (interval) pause(); else start();
        haptic($('#focusStart'));
      });
      $('#focusReset').addEventListener('click', () => { reset(); haptic($('#focusReset')); });
      setupAmbient();
      setMode('work');
    }
  };
})();

/* ============================================================
   PWA — register service worker (inline data URL fallback)
============================================================ */
function registerSW () {
  if (!('serviceWorker' in navigator)) return;
  // Lightweight inline SW registration — tries sw.js, falls back silently
  navigator.serviceWorker.register('sw.js').catch(() => { /* OK in dev */ });
}

/* ============================================================
   BOOT
============================================================ */
function boot () {
  applyTheme();
  applyAccent();

  setupSettings();
  setupTabs();
  Clock.init();
  Alarms.init();
  Stopwatch.init();
  Timer.init();
  Focus.init();

  // Reveal app, fade splash
  setTimeout(() => {
    $('#splash').classList.add('fade-out');
    $('#app').hidden = false;
    setTimeout(() => $('#splash').remove(), 700);
  }, 1700);

  // System theme listener (auto)
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (state.theme === 'auto') applyTheme();
  });

  registerSW();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

})();
