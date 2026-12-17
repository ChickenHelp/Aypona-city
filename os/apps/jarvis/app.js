/* ============================================================
   J.A.R.V.I.S — app.js
   Logique vocale et orchestration des états UI
   ============================================================ */

(() => {
  'use strict';

  /* -----------------------------------------------------------
   * Configuration
   * --------------------------------------------------------- */

  // En production sur Netlify, on tape la Function (clé API masquée côté serveur).
  // En local sans `netlify dev`, on peut mettre une URL absolue ou laisser ainsi.
  const API_ENDPOINT = '/.netlify/functions/jarvis-jarvis';

  // Langue cible pour reco + synthèse
  const LOCALE = 'fr-FR';

  // Historique conversationnel (passé à l'API à chaque tour pour la continuité)
  const conversation = [];
  const MAX_TURNS = 12; // garde-fou pour ne pas grossir indéfiniment

  /* -----------------------------------------------------------
   * Sélecteurs DOM
   * --------------------------------------------------------- */

  const $ = (id) => document.getElementById(id);

  const orb           = $('orb');
  const statusValue   = $('status-value');
  const voiceValue    = $('voice-value');
  const modelValue    = $('model-value');
  const latencyValue  = $('latency-value');
  const turnsValue    = $('turns-value');
  const clockEl       = $('clock');
  const userTextEl    = $('user-text');
  const aiTextEl      = $('ai-text');

  const textFallbackBtn = $('text-fallback-btn');
  const textModal       = $('text-modal');
  const textInput       = $('text-input');
  const textSendBtn     = $('text-send');
  const textCancelBtn   = $('text-cancel');

  /* -----------------------------------------------------------
   * Gestion d'état UI
   * --------------------------------------------------------- */

  const STATES = {
    IDLE:      { label: 'IDLE',      attr: 'idle' },
    LISTENING: { label: 'LISTENING', attr: 'listening' },
    THINKING:  { label: 'THINKING',  attr: 'thinking' },
    SPEAKING:  { label: 'SPEAKING',  attr: 'speaking' },
    ERROR:     { label: 'ERROR',     attr: 'error' },
  };

  function setState(state) {
    document.body.dataset.state = state.attr;
    statusValue.textContent = state.label;
  }

  setState(STATES.IDLE);

  /* -----------------------------------------------------------
   * Horloge HUD
   * --------------------------------------------------------- */

  function tickClock() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    clockEl.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  tickClock();
  setInterval(tickClock, 1000);

  /* -----------------------------------------------------------
   * Synthèse vocale (Text-to-Speech)
   * --------------------------------------------------------- */

  const synth = window.speechSynthesis;
  let selectedVoice = null;

  // Sélection préférentielle d'une voix française (idéalement masculine, comme Jarvis)
  function pickVoice() {
    if (!synth) return;
    const voices = synth.getVoices();
    if (!voices.length) return;

    // Préférences en ordre : voix masculine FR > toute voix FR > première dispo
    const preferences = [
      v => v.lang.startsWith('fr') && /thomas|nicolas|daniel|paul|henri|antoine/i.test(v.name),
      v => v.lang.startsWith('fr') && /google/i.test(v.name),
      v => v.lang.startsWith('fr'),
      v => true,
    ];
    for (const pref of preferences) {
      const found = voices.find(pref);
      if (found) { selectedVoice = found; break; }
    }
    voiceValue.textContent = selectedVoice
      ? selectedVoice.name.split(' ')[0].toUpperCase().slice(0, 10)
      : 'DEFAULT';
  }

  // Les voix se chargent souvent de façon asynchrone
  if (synth) {
    pickVoice();
    synth.onvoiceschanged = pickVoice;
  } else {
    voiceValue.textContent = 'N/A';
  }

  function speak(text) {
    if (!synth || !text) return;
    // Annule toute synthèse en cours
    synth.cancel();

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = LOCALE;
    utter.rate = 1.0;
    utter.pitch = 0.95; // légèrement grave, ton Jarvis
    if (selectedVoice) utter.voice = selectedVoice;

    utter.onstart = () => setState(STATES.SPEAKING);
    utter.onend   = () => setState(STATES.IDLE);
    utter.onerror = () => setState(STATES.IDLE);

    synth.speak(utter);
  }

  /* -----------------------------------------------------------
   * Reconnaissance vocale (Speech-to-Text)
   * --------------------------------------------------------- */

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let isListening = false;

  function initRecognition() {
    if (!SpeechRecognition) {
      console.warn('SpeechRecognition non disponible dans ce navigateur.');
      return false;
    }
    recognition = new SpeechRecognition();
    recognition.lang = LOCALE;
    recognition.continuous = false;       // un tour à la fois
    recognition.interimResults = true;     // affichage en direct
    recognition.maxAlternatives = 1;

    let finalTranscript = '';

    recognition.onstart = () => {
      isListening = true;
      finalTranscript = '';
      userTextEl.textContent = 'Écoute…';
      setState(STATES.LISTENING);
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += transcript;
        else interim += transcript;
      }
      userTextEl.textContent = (finalTranscript + interim) || 'Écoute…';
    };

    recognition.onerror = (event) => {
      console.error('Reco error :', event.error);
      isListening = false;
      if (event.error === 'no-speech') {
        userTextEl.textContent = 'Aucune voix détectée.';
        setState(STATES.IDLE);
      } else if (event.error === 'not-allowed') {
        userTextEl.textContent = 'Accès micro refusé. Utilisez la saisie manuelle.';
        setState(STATES.ERROR);
      } else {
        userTextEl.textContent = `Erreur reco : ${event.error}`;
        setState(STATES.ERROR);
      }
    };

    recognition.onend = () => {
      isListening = false;
      const text = finalTranscript.trim();
      if (text) {
        sendToJarvis(text);
      } else if (document.body.dataset.state === 'listening') {
        setState(STATES.IDLE);
      }
    };

    return true;
  }

  function startListening() {
    // Si une synthèse est en cours, on l'interrompt
    if (synth && synth.speaking) synth.cancel();

    if (!recognition && !initRecognition()) {
      // Pas de reco vocale dispo → ouvre le fallback texte
      openTextModal();
      return;
    }
    if (isListening) {
      recognition.stop();
      return;
    }
    try {
      recognition.start();
    } catch (err) {
      console.error('Impossible de démarrer la reconnaissance :', err);
      setState(STATES.IDLE);
    }
  }

  /* -----------------------------------------------------------
   * Appel à Jarvis (Netlify Function → Claude)
   * --------------------------------------------------------- */

  async function sendToJarvis(userText) {
    setState(STATES.THINKING);
    aiTextEl.textContent = '…';

    // On enregistre le tour utilisateur dans l'historique
    conversation.push({ role: 'user', content: userText });
    // Limite douce de l'historique
    while (conversation.length > MAX_TURNS * 2) conversation.shift();

    const t0 = performance.now();
    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: conversation }),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status} — ${errBody.slice(0, 200)}`);
      }

      const data = await res.json();
      const reply = (data.reply || '').trim();
      const latency = Math.round(performance.now() - t0);
      latencyValue.textContent = `${latency} ms`;

      // Affiche le provider qui a effectivement répondu (groq / gemini)
      if (data.provider) {
        modelValue.textContent = data.provider.toUpperCase();
      }

      if (!reply) throw new Error('Réponse vide du serveur.');

      conversation.push({ role: 'assistant', content: reply });
      turnsValue.textContent = String(Math.floor(conversation.length / 2));

      aiTextEl.textContent = reply;
      speak(reply);
    } catch (err) {
      console.error('Erreur Jarvis :', err);
      // On retire le tour utilisateur ajouté pour ne pas polluer l'historique
      conversation.pop();
      const msg = `Désolé Monsieur, une erreur est survenue : ${err.message}`;
      aiTextEl.textContent = msg;
      setState(STATES.ERROR);
      setTimeout(() => setState(STATES.IDLE), 2500);
    }
  }

  /* -----------------------------------------------------------
   * Modale fallback texte
   * --------------------------------------------------------- */

  function openTextModal() {
    textModal.hidden = false;
    setTimeout(() => textInput.focus(), 50);
  }
  function closeTextModal() {
    textModal.hidden = true;
    textInput.value = '';
  }

  textFallbackBtn.addEventListener('click', openTextModal);
  textCancelBtn.addEventListener('click', closeTextModal);
  textSendBtn.addEventListener('click', () => {
    const txt = textInput.value.trim();
    if (!txt) return;
    closeTextModal();
    userTextEl.textContent = txt;
    sendToJarvis(txt);
  });
  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      textSendBtn.click();
    } else if (e.key === 'Escape') {
      closeTextModal();
    }
  });

  /* -----------------------------------------------------------
   * Interactions : clic orbe + raccourci Espace
   * --------------------------------------------------------- */

  orb.addEventListener('click', startListening);
  orb.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      startListening();
    }
  });

  document.addEventListener('keydown', (e) => {
    // Espace global = écoute (sauf si on tape dans un champ)
    if (e.code === 'Space' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      startListening();
    }
  });

  /* -----------------------------------------------------------
   * Premier message d'accueil
   * --------------------------------------------------------- */

  // Au tout premier clic utilisateur, on peut amorcer la synthèse
  // (certains navigateurs bloquent speechSynthesis tant qu'il n'y a pas eu d'interaction)
  document.addEventListener('click', function welcome() {
    if (synth && selectedVoice) {
      // Réveil silencieux du moteur de synthèse
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      synth.speak(u);
    }
    document.removeEventListener('click', welcome);
  }, { once: true });

  console.info('%cJ.A.R.V.I.S online.', 'color:#4ddbff;font-family:monospace;');
})();
