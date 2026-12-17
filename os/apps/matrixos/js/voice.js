/* ============================================================
   voice.js — Web Speech API output
   Tuned for Matrix vibe: pitch down, rate slowed, deep voices preferred.
   Auto-detects sentence language (FR/EN) to pick matching voice.
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  const supported = 'speechSynthesis' in window;

  const STORAGE_KEY = 'mx.voice';
  let enabled = false;
  let voices = [];
  let primaryEN = null;
  let primaryFR = null;

  // Preferred voice names by language (deeper / more cinematic sound)
  const PREFER_EN = [
    'Daniel',                    // macOS — deep British
    'Alex',                      // macOS — classic synthetic male
    'Aaron', 'Fred',             // macOS legacy
    'Microsoft David',           // Windows — deep male
    'Microsoft Mark',            // Windows
    'Microsoft Guy',             // Windows 11 neural
    'Google UK English Male',
    'Google US English',
  ];
  const PREFER_FR = [
    'Thomas',                    // macOS — French male
    'Henri',
    'Microsoft Paul',            // Windows FR male
    'Microsoft Henri',
    'Google français',
  ];

  function loadVoices() {
    if (!supported) return;
    voices = speechSynthesis.getVoices() || [];

    // Pick the first preferred name that exists, fallback to first lang match
    function pick(prefList, langPrefix) {
      for (const name of prefList) {
        const v = voices.find((x) => x.name.includes(name));
        if (v) return v;
      }
      return voices.find((x) => x.lang?.toLowerCase().startsWith(langPrefix)) || null;
    }

    primaryEN = pick(PREFER_EN, 'en');
    primaryFR = pick(PREFER_FR, 'fr');
  }

  if (supported) {
    loadVoices();
    // getVoices() is populated async in many browsers
    speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
  }

  /* ─────────── language detection ─────────── */
  // Simple heuristic: count common French stop-words. Defaults to EN.
  const FR_STOPWORDS = new Set([
    'le','la','les','un','une','des','du','de','d',
    'tu','vous','nous','je','il','elle','on','ils','elles',
    'est','sont','êtes','suis','sommes','étais','être','avoir',
    'dans','avec','pour','par','sur','sous','sans','vers','chez',
    'mais','ou','et','donc','car','ni','que','qui','quoi','quand','où','dont',
    'ne','pas','plus','rien','jamais','toujours','déjà','très','trop',
    'cette','ces','mon','ma','mes','ton','ta','tes','son','sa','ses','notre','votre','leur',
    'fait','dit','être','avoir','peux','peut','dois','doit','vais','va','allons',
    'oui','non','si','ainsi','donc',
  ]);
  const EN_STOPWORDS = new Set([
    'the','a','an','this','that','these','those',
    'i','you','he','she','it','we','they',
    'is','are','am','was','were','be','been','being','have','has','had',
    'do','does','did','will','would','can','could','should','must','may',
    'and','or','but','so','because','if','then','than',
    'in','on','at','of','to','for','with','from','about','into','under','over','between',
    'not','no','yes',
  ]);

  function detectLang(text) {
    const tokens = text.toLowerCase().match(/[a-zàâäéèêëîïôöùûüç']+/g) || [];
    if (tokens.length === 0) return 'en';
    let fr = 0, en = 0;
    for (const t of tokens) {
      if (FR_STOPWORDS.has(t)) fr++;
      if (EN_STOPWORDS.has(t)) en++;
    }
    // Accent presence is a strong FR signal
    if (/[àâäéèêëîïôöùûüç]/i.test(text)) fr += 2;
    return fr > en ? 'fr' : 'en';
  }

  function pickVoice(lang) {
    if (lang === 'fr' && primaryFR) return primaryFR;
    if (primaryEN) return primaryEN;
    return voices[0] || null;
  }

  /* ─────────── text cleaning for speech ─────────── */
  // Strip the parts that shouldn't be spoken (brackets metadata, glyphs).
  function stripForSpeech(text) {
    let out = text;
    out = out.replace(/\[[^\]]+\]/g, ' ');                    // [SECTOR 4.07] etc.
    out = out.replace(/[▶◉►◆▮·›‹▌▮►◀▼▲★☆]/g, ' ');             // decorative glyphs
    out = out.replace(/\b0x[0-9A-Fa-f]+\b/g, ' ');             // hex IDs (boring spoken)
    out = out.replace(/\bSOUL-[A-F0-9-]+\b/gi, 'a soul');      // soul ids
    out = out.replace(/\bSEC-?[\d.]+\b/gi, 'a sector');        // sector codes
    out = out.replace(/\s+/g, ' ').trim();
    return out;
  }

  /* ─────────── speech engine ─────────── */
  function speak(text) {
    if (!enabled || !supported) return;
    const clean = stripForSpeech(text);
    if (!clean) return;

    const lang = detectLang(clean);
    const voice = pickVoice(lang);

    const utt = new SpeechSynthesisUtterance(clean);
    if (voice) utt.voice = voice;
    utt.lang = lang === 'fr' ? 'fr-FR' : 'en-US';

    const isZion = MX.mode?.current === 'zion';
    // Matrix = deeper, slower, omniscient. Zion = warmer, slightly faster, human.
    utt.pitch  = isZion ? 0.92 : 0.70;
    utt.rate   = isZion ? 0.98 : 0.88;
    utt.volume = 0.95;

    // Pause wake-word while we speak so the mic doesn't pick up our own voice
    // and re-trigger on words like "matrix" inside our own replies.
    utt.onstart = () => { MX.wakeWord?.pause?.(); };
    utt.onend   = () => { MX.wakeWord?.resume?.(); };
    utt.onerror = () => { MX.wakeWord?.resume?.(); };

    speechSynthesis.speak(utt);
  }

  function speakSentence(text) { speak(text); }

  function cancel() {
    if (supported) {
      try { speechSynthesis.cancel(); } catch (e) {}
    }
  }

  function toggle() {
    if (!supported) return false;
    enabled = !enabled;
    if (!enabled) cancel();
    try { localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0'); } catch (e) {}
    return enabled;
  }

  function enable()  { if (supported) enabled = true; }
  function disable() { enabled = false; cancel(); }

  // Restore preference but don't auto-speak until user interacts
  try {
    if (localStorage.getItem(STORAGE_KEY) === '1') enabled = true;
  } catch (e) {}

  /* ─────────── public API ─────────── */
  MX.voice = {
    speak, speakSentence, cancel, toggle, enable, disable,
    isEnabled:  () => enabled,
    isSupported: () => supported,
    getVoiceName: () => {
      const isZion = MX.mode?.current === 'zion';
      return (primaryEN?.name || 'default') + (primaryFR ? ` · fr: ${primaryFR.name}` : '');
    },
    detectLang,
  };
})();
