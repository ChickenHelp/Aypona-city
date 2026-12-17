/* ===========================================================
   iMessage Aypona V3 — Frontend
   - Auth pseudo + code 6 chiffres
   - API Netlify Functions
   - Polling temps réel (2 s)
   - Toutes les fonctions iMessage de la V2 (réactions, swipe…)
   =========================================================== */

(() => {
  'use strict';

  /* =========================================================
     ÉLÉMENTS DOM
     ========================================================= */
  const $ = (id) => document.getElementById(id);
  const $app           = $('app');
  const $convoList     = $('convo-list');
  const $dirList       = $('dir-list');
  const $messages      = $('messages');
  const $input         = $('input');
  const $send          = $('send');
  const $backBtn       = $('back-btn');
  const $backBadge     = $('back-badge');
  const $infoBtn       = $('info-btn');
  const $composeBtn    = $('compose-btn');
  const $logoutBtn     = $('logout-btn');
  const $search        = $('search');
  const $dirSearch     = $('dir-search');
  const $dirBack       = $('dir-back');
  const $chatName      = $('chat-name');
  const $chatAvatar    = $('chat-avatar');
  const $sheet         = $('sheet');
  const $sheetBackdrop = $('sheet-backdrop');
  const $sheetContent  = $('sheet-content');
  const $toast         = $('toast');
  const $mePseudo      = $('me-pseudo');

  // Auth
  const $authTabs      = document.querySelectorAll('.auth-tab');
  const $authLogin     = $('auth-login');
  const $authRegister  = $('auth-register');
  const $authCodeShown = $('auth-code-shown');
  const $loginBtn      = $('login-btn');
  const $regBtn        = $('reg-btn');
  const $loginPseudo   = $('login-pseudo');
  const $loginCode     = $('login-code');
  const $regPseudo     = $('reg-pseudo');
  const $loginError    = $('login-error');
  const $regError      = $('reg-error');
  const $codeValue     = $('code-value');
  const $codeContinue  = $('code-continue');

  /* =========================================================
     CONSTANTES & ÉTAT
     ========================================================= */
  const API_URL = '/.netlify/functions/aymessage-api';
  const SESSION_KEY = 'imessage.session.v3';
  const POLL_INTERVAL = 2000;

  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg, #A78BFA, #6D28D9)',
    'linear-gradient(135deg, #FB7185, #E11D48)',
    'linear-gradient(135deg, #34D399, #059669)',
    'linear-gradient(135deg, #FBBF24, #D97706)',
    'linear-gradient(135deg, #60A5FA, #2563EB)',
    'linear-gradient(135deg, #F472B6, #BE185D)',
    'linear-gradient(135deg, #818CF8, #4338CA)',
  ];

  /** @type {{ token: string|null, pseudo: string|null }} */
  let session = loadSession();
  /** @type {{[id:string]: { id:string, otherPseudo:string, otherPseudoLower:string, messages:any[] }}} */
  let conversations = {};
  /** @type {string|null} */
  let activeConvId = null;
  let pollTimer = null;
  let lastPoll = 0;
  let editing = false;

  /* =========================================================
     SESSION
     ========================================================= */
  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { token: null, pseudo: null };
  }
  function saveSession() { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
  function clearSession() {
    session = { token: null, pseudo: null };
    localStorage.removeItem(SESSION_KEY);
  }

  /* =========================================================
     API
     ========================================================= */
  async function api(action, body = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (session.token) headers.Authorization = 'Bearer ' + session.token;
    const res = await fetch(API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, ...body }),
    });
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) {
      const err = new Error(data.error || `Erreur ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* =========================================================
     NAVIGATION ENTRE VUES
     ========================================================= */
  function showView(name) {
    $app.dataset.view = name;
    if (name !== 'chat') {
      activeConvId = null;
      stopPolling();
      if (name === 'list') startPolling();
    } else {
      startPolling();
    }
  }

  /* =========================================================
     AUDIO + HAPTIC (V2)
     ========================================================= */
  let audioCtx = null;
  let soundEnabled = true;
  function getAudio() {
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch { return null; }
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }
  function playSendSound() {
    if (!soundEnabled) return;
    const ctx = getAudio(); if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    filter.type = 'highpass'; filter.frequency.value = 600;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(700, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + 0.13);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.18);
  }
  function playReceiveSound() {
    if (!soundEnabled) return;
    const ctx = getAudio(); if (!ctx) return;
    [{ f: 1568, t: 0 }, { f: 1175, t: 0.10 }].forEach(({ f, t }) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = f;
      const start = ctx.currentTime + t;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(start); osc.stop(start + 0.26);
    });
  }
  function playReactionSound() {
    if (!soundEnabled) return;
    const ctx = getAudio(); if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.1);
  }
  function haptic(p = 8) { if (navigator.vibrate) navigator.vibrate(p); }

  /* =========================================================
     UTIL
     ========================================================= */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
    })[c]);
  }
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  function formatTime(ts) {
    return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  function formatRelTime(ts) {
    const d = new Date(ts), now = new Date(), diff = now - d;
    if (diff < 60_000) return "à l'instant";
    if (diff < 86_400_000 && d.getDate() === now.getDate())
      return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (diff < 7 * 86_400_000) return d.toLocaleDateString('fr-FR', { weekday: 'short' });
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric' });
  }
  function formatDateLabel(ts) {
    const d = new Date(ts), now = new Date();
    const sameDay = (a, b) => a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
    if (sameDay(d, now)) return "Aujourd'hui";
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (sameDay(d, y)) return 'Hier';
    return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function formatFullDate(ts) { return new Date(ts).toLocaleString('fr-FR'); }
  function formatPreview(msg, mePseudo) {
    const isMine = msg.fromLower === mePseudo.toLowerCase();
    const prefix = isMine ? 'Vous : ' : '';
    return escapeHtml(prefix + msg.text.replace(/\s+/g, ' ').trim()).slice(0, 100);
  }

  function avatarColor(pseudo) {
    let h = 0;
    for (let i = 0; i < pseudo.length; i++) h = (h * 31 + pseudo.charCodeAt(i)) >>> 0;
    return AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length];
  }

  function showToast(msg, ms = 2200) {
    $toast.textContent = msg;
    $toast.hidden = false;
    requestAnimationFrame(() => $toast.classList.add('show'));
    setTimeout(() => {
      $toast.classList.remove('show');
      setTimeout(() => { $toast.hidden = true; }, 280);
    }, ms);
  }

  /* =========================================================
     AUTH UI
     ========================================================= */
  function bindAuth() {
    $authTabs.forEach(t => t.addEventListener('click', () => {
      $authTabs.forEach(x => x.classList.toggle('active', x === t));
      $authLogin.hidden    = t.dataset.tab !== 'login';
      $authRegister.hidden = t.dataset.tab !== 'register';
      $authCodeShown.hidden = true;
    }));

    $loginBtn.addEventListener('click', doLogin);
    $regBtn.addEventListener('click', doRegister);
    $codeContinue.addEventListener('click', enterApp);

    // Submit on Enter
    [$loginPseudo, $loginCode].forEach(el =>
      el.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); })
    );
    $regPseudo.addEventListener('keydown', e => { if (e.key === 'Enter') doRegister(); });

    // Code field : numeric only
    $loginCode.addEventListener('input', e => {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
    });
  }

  async function doLogin() {
    $loginError.hidden = true;
    const pseudo = $loginPseudo.value.trim();
    const code = $loginCode.value.trim();
    if (!pseudo || !code) {
      showAuthError($loginError, 'Renseigne ton pseudo et ton code');
      return;
    }
    $loginBtn.disabled = true;
    try {
      const data = await api('login', { pseudo, code });
      session = { token: data.token, pseudo: data.pseudo };
      saveSession();
      haptic(8);
      enterApp();
    } catch (err) {
      showAuthError($loginError, err.message || 'Connexion impossible');
      haptic([20, 60, 20]);
    } finally {
      $loginBtn.disabled = false;
    }
  }

  async function doRegister() {
    $regError.hidden = true;
    const pseudo = $regPseudo.value.trim();
    if (!pseudo) {
      showAuthError($regError, 'Choisis un pseudo');
      return;
    }
    $regBtn.disabled = true;
    try {
      const data = await api('register', { pseudo });
      session = { token: data.token, pseudo: data.pseudo };
      saveSession();
      // Affiche le code une seule fois
      $codeValue.textContent = data.code;
      $authLogin.hidden = true;
      $authRegister.hidden = true;
      $authCodeShown.hidden = false;
      haptic([8, 40, 8]);
    } catch (err) {
      showAuthError($regError, err.message || 'Création impossible');
      haptic([20, 60, 20]);
    } finally {
      $regBtn.disabled = false;
    }
  }

  function showAuthError(el, msg) {
    el.textContent = msg;
    el.hidden = false;
  }

  function enterApp() {
    $mePseudo.textContent = session.pseudo;
    showView('list');
    refreshInbox();
  }

  /* =========================================================
     LISTE DES CONVERSATIONS
     ========================================================= */
  async function refreshInbox() {
    try {
      const data = await api('inbox');
      conversations = {};
      data.conversations.forEach(c => { conversations[c.id] = c; });
      lastPoll = data.now;
      renderList();
    } catch (err) {
      if (err.status === 401) handleAuthExpired();
      else showToast('Erreur de chargement');
    }
  }

  function renderList(filter = '') {
    const q = filter.trim().toLowerCase();
    const items = Object.values(conversations)
      .filter(c => {
        if (!q) return true;
        if (c.otherPseudo.toLowerCase().includes(q)) return true;
        const last = c.messages[c.messages.length - 1];
        return last && last.text.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const la = a.messages[a.messages.length - 1]?.ts || 0;
        const lb = b.messages[b.messages.length - 1]?.ts || 0;
        return lb - la;
      });

    $convoList.innerHTML = '';
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `
        <div class="empty-state-title">Aucun message</div>
        <div class="empty-state-text">Touche le bouton ✏️ en haut à droite pour démarrer une conversation.</div>`;
      $convoList.appendChild(empty);
    } else {
      items.forEach(c => $convoList.appendChild(buildConvoRow(c)));
    }
    updateBackBadge();
  }

  function buildConvoRow(conv) {
    const row = document.createElement('div');
    row.className = 'convo-row';
    row.dataset.convId = conv.id;
    row.setAttribute('role', 'listitem');

    const last = conv.messages[conv.messages.length - 1];
    const myKey = session.pseudo.toLowerCase();
    const isUnread = last && last.fromLower !== myKey
      && (!Array.isArray(last.readBy) || !last.readBy.includes(myKey));

    row.innerHTML = `
      <div class="convo-avatar ${isUnread ? 'unread' : ''}" style="background: ${avatarColor(conv.otherPseudo)}">
        ${escapeHtml(conv.otherPseudo.slice(0, 1).toUpperCase())}
      </div>
      <div class="convo-meta">
        <div class="convo-name">${escapeHtml(conv.otherPseudo)}</div>
        <div class="convo-preview">${last ? formatPreview(last, session.pseudo) : '—'}</div>
      </div>
      <div class="convo-right">
        <span class="convo-time">${last ? formatRelTime(last.ts) : ''}</span>
        <span class="convo-chevron">
          <svg viewBox="0 0 24 24" width="14" height="14"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </span>
      </div>`;
    row.addEventListener('click', () => openConversation(conv.id));
    return row;
  }

  function updateBackBadge() {
    const myKey = session.pseudo?.toLowerCase();
    if (!myKey) { $backBadge.hidden = true; return; }
    const unread = Object.values(conversations).filter(c => {
      const last = c.messages[c.messages.length - 1];
      return last && last.fromLower !== myKey
        && (!Array.isArray(last.readBy) || !last.readBy.includes(myKey));
    }).length;
    if (unread > 0) {
      $backBadge.hidden = false;
      $backBadge.textContent = String(unread);
    } else {
      $backBadge.hidden = true;
    }
  }

  /* =========================================================
     ANNUAIRE — choisir un destinataire
     ========================================================= */
  async function openDirectory() {
    showView('directory');
    $dirList.innerHTML = '<div class="empty-state"><div class="empty-state-text">Chargement…</div></div>';
    $dirSearch.value = '';
    try {
      const data = await api('users');
      renderDirectory(data.users);
    } catch (err) {
      if (err.status === 401) handleAuthExpired();
      else $dirList.innerHTML = '<div class="empty-state"><div class="empty-state-text">Erreur de chargement.</div></div>';
    }
  }

  function renderDirectory(users, filter = '') {
    const q = filter.trim().toLowerCase();
    const items = users.filter(u => !q || u.pseudo.toLowerCase().includes(q));

    if (items.length === 0) {
      $dirList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-title">Aucun utilisateur</div>
          <div class="empty-state-text">Aucun pseudo ne correspond à ta recherche.</div>
        </div>`;
      return;
    }

    $dirList.innerHTML = '';
    items.forEach(u => {
      const row = document.createElement('div');
      row.className = 'convo-row';
      row.innerHTML = `
        <div class="convo-avatar" style="background: ${avatarColor(u.pseudo)}">
          ${escapeHtml(u.pseudo.slice(0, 1).toUpperCase())}
        </div>
        <div class="convo-meta">
          <div class="convo-name">${escapeHtml(u.pseudo)}</div>
          <div class="convo-preview">Toucher pour démarrer une conversation</div>
        </div>
        <div class="convo-right">
          <span class="convo-chevron">
            <svg viewBox="0 0 24 24" width="14" height="14"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </span>
        </div>`;
      row.addEventListener('click', () => startConversationWith(u.pseudo));
      $dirList.appendChild(row);
    });
  }

  // Quand on tape sur un utilisateur dans l'annuaire :
  //  - si on a déjà une conv avec lui, on l'ouvre
  //  - sinon on crée une conv vide en local (sera envoyée au 1er message)
  function startConversationWith(otherPseudo) {
    const otherKey = otherPseudo.toLowerCase();
    let conv = Object.values(conversations).find(c => c.otherPseudoLower === otherKey);
    if (!conv) {
      // Conv "virtuelle" — pas encore de message, donc pas encore d'id côté serveur
      const id = '__draft__::' + otherKey;
      conv = {
        id,
        otherPseudo,
        otherPseudoLower: otherKey,
        messages: [],
      };
      conversations[id] = conv;
    }
    openConversation(conv.id);
  }

  /* =========================================================
     CHAT
     ========================================================= */
  async function openConversation(convId) {
    activeConvId = convId;
    showView('chat');
    renderChat();
    autoScroll(false);
    // Marquer comme lu côté serveur
    const conv = conversations[convId];
    if (conv && !convId.startsWith('__draft__')) {
      try { await api('read', { otherPseudo: conv.otherPseudoLower }); }
      catch {}
      // Optimiste local
      const myKey = session.pseudo.toLowerCase();
      conv.messages.forEach(m => {
        if (!Array.isArray(m.readBy)) m.readBy = [];
        if (!m.readBy.includes(myKey)) m.readBy.push(myKey);
      });
    }
  }

  function backToList() {
    closeOpenSwipe();
    showView('list');
    renderList($search.value);
  }

  function renderChat() {
    const conv = conversations[activeConvId];
    if (!conv) return;

    $chatName.textContent = conv.otherPseudo;
    $chatAvatar.style.background = avatarColor(conv.otherPseudo);
    $chatAvatar.querySelector('span').textContent = conv.otherPseudo.slice(0, 1).toUpperCase();

    $messages.innerHTML = '';

    if (conv.messages.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `
        <div class="empty-state-title">Démarre la conversation</div>
        <div class="empty-state-text">Envoie le premier message à ${escapeHtml(conv.otherPseudo)}</div>`;
      $messages.appendChild(empty);
      return;
    }

    const TIME_GAP = 5 * 60 * 1000;
    let lastTs = 0, lastFrom = null;
    const myKey = session.pseudo.toLowerCase();

    conv.messages.forEach((msg, i) => {
      if (msg.ts - lastTs > TIME_GAP) {
        $messages.appendChild(buildSeparator(msg.ts));
      }
      const next = conv.messages[i + 1];
      const isFirstOfGroup = msg.fromLower !== lastFrom || msg.ts - lastTs > TIME_GAP;
      const isLastOfGroup  = !next || next.fromLower !== msg.fromLower || (next.ts - msg.ts > TIME_GAP);

      $messages.appendChild(buildBubble(msg, { isFirstOfGroup, isLastOfGroup, myKey }));
      lastTs = msg.ts;
      lastFrom = msg.fromLower;
    });

    renderStatus();
  }

  function buildSeparator(ts) {
    const div = document.createElement('div');
    div.className = 'date-separator';
    div.innerHTML = `${formatDateLabel(ts)} <span class="time-light">${formatTime(ts)}</span>`;
    return div;
  }

  function buildBubble(msg, { isFirstOfGroup, isLastOfGroup, myKey }) {
    const isMine = msg.fromLower === myKey;
    const row = document.createElement('div');
    row.className = `row ${isMine ? 'sent' : 'received'}`;
    row.dataset.msgId = msg.id;
    if (isFirstOfGroup) row.classList.add('first-of-group');
    if (isLastOfGroup)  row.classList.add('last-of-group');

    const swipeable = document.createElement('div');
    swipeable.className = 'swipeable';
    const wrap = document.createElement('div');
    wrap.className = 'bubble-wrap';
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.textContent = msg.text;
    bubble.title = formatFullDate(msg.ts);
    wrap.appendChild(bubble);

    if (msg.reaction) {
      const r = document.createElement('span');
      r.className = 'reaction';
      r.textContent = msg.reaction;
      r.setAttribute('aria-label', `Réaction ${msg.reaction}`);
      wrap.appendChild(r);
    }

    swipeable.appendChild(wrap);
    row.appendChild(swipeable);

    if (isMine) {
      const del = document.createElement('button');
      del.className = 'delete-action';
      del.textContent = 'Supprimer';
      del.addEventListener('click', e => {
        e.stopPropagation();
        deleteMessage(msg.id);
      });
      row.appendChild(del);
    }

    attachDoubleTap(bubble, () => toggleReaction(msg.id));
    return row;
  }

  function renderStatus() {
    document.querySelectorAll('.status').forEach(el => el.remove());
    const conv = conversations[activeConvId];
    if (!conv) return;
    const myKey = session.pseudo.toLowerCase();
    let lastSentIdx = -1;
    for (let i = conv.messages.length - 1; i >= 0; i--) {
      if (conv.messages[i].fromLower === myKey) { lastSentIdx = i; break; }
    }
    if (lastSentIdx === -1) return;
    const msg = conv.messages[lastSentIdx];
    // Lu = le destinataire l'a marqué lu
    const otherKey = conv.otherPseudoLower;
    const read = Array.isArray(msg.readBy) && msg.readBy.includes(otherKey);
    const row = document.querySelector(`.row[data-msg-id="${msg.id}"]`);
    if (!row) return;
    const status = document.createElement('div');
    status.className = 'status' + (read ? ' read' : '');
    status.innerHTML = read ? '<strong>Lu</strong>' : 'Distribué';
    row.insertAdjacentElement('afterend', status);
  }

  /* =========================================================
     ENVOI
     ========================================================= */
  async function sendMessage() {
    const conv = conversations[activeConvId];
    if (!conv) return;
    const text = $input.value.trim();
    if (!text) return;

    // 1. Optimistic insert (avec id temporaire)
    const tempId = '__tmp_' + Date.now();
    const myPseudo = session.pseudo;
    const myKey = myPseudo.toLowerCase();
    const optimistic = {
      id: tempId,
      from: myPseudo, fromLower: myKey,
      to: conv.otherPseudo, toLower: conv.otherPseudoLower,
      text, ts: Date.now(),
      reaction: null,
      readBy: [myKey],
      _pending: true,
    };
    conv.messages.push(optimistic);

    $input.value = '';
    autoResize();
    updateSendButton();
    playSendSound();
    haptic(8);
    renderChat();
    autoScroll();

    // 2. Si conv en draft, on remplace l'id local par l'id réel après le send
    try {
      const data = await api('send', { to: conv.otherPseudoLower, text });
      // Remplacer le message optimiste par le vrai
      const idx = conv.messages.findIndex(m => m.id === tempId);
      if (idx !== -1) conv.messages[idx] = data.message;
      // Si conv était un draft, "promouvoir" en conv réelle
      if (conv.id.startsWith('__draft__')) {
        delete conversations[conv.id];
        const realId = [myKey, conv.otherPseudoLower].sort().join('::');
        conv.id = realId;
        conversations[realId] = conv;
        activeConvId = realId;
      }
      renderChat();
    } catch (err) {
      if (err.status === 401) handleAuthExpired();
      else {
        // Marquer le message comme échoué
        const idx = conv.messages.findIndex(m => m.id === tempId);
        if (idx !== -1) conv.messages[idx]._failed = true;
        showToast('Échec de l\'envoi');
        renderChat();
      }
    }
  }

  /* =========================================================
     RÉACTIONS / SUPPRESSION
     ========================================================= */
  function attachDoubleTap(el, handler) {
    let last = 0;
    el.addEventListener('click', () => {
      const now = Date.now();
      if (now - last < 350) { handler(); last = 0; } else { last = now; }
    });
  }

  async function toggleReaction(msgId) {
    const conv = conversations[activeConvId];
    if (!conv) return;
    const msg = conv.messages.find(m => m.id === msgId);
    if (!msg) return;
    const newReaction = msg.reaction === '❤️' ? null : '❤️';

    // Optimistic
    msg.reaction = newReaction;
    const bubble = document.querySelector(`.row[data-msg-id="${msgId}"] .bubble`);
    if (bubble) {
      bubble.classList.remove('tap-bump');
      void bubble.offsetWidth;
      bubble.classList.add('tap-bump');
    }
    playReactionSound();
    haptic(12);
    renderChat();

    try {
      await api('react', { msgId, otherPseudo: conv.otherPseudoLower, reaction: newReaction });
    } catch (err) {
      if (err.status === 401) handleAuthExpired();
      else showToast('Réaction non sauvegardée');
    }
  }

  async function deleteMessage(msgId) {
    const conv = conversations[activeConvId];
    if (!conv) return;
    const idx = conv.messages.findIndex(m => m.id === msgId);
    if (idx === -1) return;

    // Optimistic
    const removed = conv.messages.splice(idx, 1)[0];
    haptic(15);
    closeOpenSwipe();
    renderChat();

    try {
      await api('delete', { msgId, otherPseudo: conv.otherPseudoLower });
    } catch (err) {
      // Rollback
      conv.messages.splice(idx, 0, removed);
      if (err.status === 401) handleAuthExpired();
      else showToast('Suppression échouée');
      renderChat();
    }
  }

  /* =========================================================
     SWIPE
     ========================================================= */
  let swipe = null;
  let openSwipeRow = null;

  function bindSwipe() {
    $messages.addEventListener('pointerdown', onPointerDown);
    $messages.addEventListener('pointermove', onPointerMove);
    $messages.addEventListener('pointerup',   onPointerUp);
    $messages.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('click', e => {
      if (!openSwipeRow) return;
      if (!e.target.closest('.row.swiped')) closeOpenSwipe();
    });
  }
  function onPointerDown(e) {
    const row = e.target.closest('.row.sent');
    if (!row) return;
    if (e.target.closest('.delete-action')) return;
    swipe = { row, startX: e.clientX, startY: e.clientY, started: false };
  }
  function onPointerMove(e) {
    if (!swipe) return;
    const dx = e.clientX - swipe.startX, dy = e.clientY - swipe.startY;
    if (!swipe.started) {
      if (Math.abs(dy) > 10) { swipe = null; return; }
      if (dx > -8) return;
      swipe.started = true;
      swipe.row.classList.add('swiping');
      if (openSwipeRow && openSwipeRow !== swipe.row) closeOpenSwipe();
    }
    if (swipe.started) {
      e.preventDefault();
      const tx = Math.max(-100, Math.min(0, dx));
      const sw = swipe.row.querySelector('.swipeable');
      sw.style.transform = `translateX(${tx}px)`;
      swipe.row.classList.toggle('swiped', tx < -50);
    }
  }
  function onPointerUp() {
    if (!swipe) return;
    const row = swipe.row;
    row.classList.remove('swiping');
    const sw = row.querySelector('.swipeable');
    if (row.classList.contains('swiped')) {
      sw.style.transform = 'translateX(-90px)';
      openSwipeRow = row;
    } else {
      sw.style.transform = '';
    }
    swipe = null;
  }
  function closeOpenSwipe() {
    if (!openSwipeRow) return;
    const sw = openSwipeRow.querySelector('.swipeable');
    if (sw) sw.style.transform = '';
    openSwipeRow.classList.remove('swiped');
    openSwipeRow = null;
  }

  /* =========================================================
     POLLING — récupère les nouveaux messages
     ========================================================= */
  function startPolling() {
    stopPolling();
    pollTimer = setInterval(pollUpdates, POLL_INTERVAL);
  }
  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  async function pollUpdates() {
    if (!session.token) return;
    if (document.hidden) return;
    try {
      const data = await api('poll', { since: lastPoll });
      lastPoll = data.now;
      if (!data.updates || data.updates.length === 0) return;

      const myKey = session.pseudo.toLowerCase();
      let hasNewIncoming = false;

      data.updates.forEach(updated => {
        const existing = conversations[updated.id];
        const beforeLast = existing
          ? existing.messages[existing.messages.length - 1]?.ts || 0 : 0;

        // Détecter si nouvelles entrées reçues (pas envoyées par moi)
        const newOnes = updated.messages.filter(m =>
          m.ts > beforeLast && m.fromLower !== myKey
        );
        if (newOnes.length > 0) hasNewIncoming = true;

        conversations[updated.id] = updated;
      });

      // Si on est dans une conv concernée, re-render
      if (activeConvId && conversations[activeConvId]) {
        renderChat();
        autoScroll();
        // Marquer comme lu
        if (hasNewIncoming) {
          const conv = conversations[activeConvId];
          api('read', { otherPseudo: conv.otherPseudoLower }).catch(() => {});
        }
      } else {
        renderList($search.value);
      }

      if (hasNewIncoming) {
        playReceiveSound();
        haptic([4, 30, 4]);
      }
    } catch (err) {
      if (err.status === 401) handleAuthExpired();
      // Sinon : silencieux pour ne pas spammer
    }
  }

  function handleAuthExpired() {
    stopPolling();
    clearSession();
    showView('auth');
    showToast('Session expirée, reconnecte-toi');
  }

  /* =========================================================
     ACTION SHEET
     ========================================================= */
  function openSheet(html) {
    $sheetContent.innerHTML = html;
    $sheet.hidden = false;
    $sheetBackdrop.hidden = false;
    requestAnimationFrame(() => {
      $sheet.classList.add('show');
      $sheetBackdrop.classList.add('show');
    });
  }
  function closeSheet() {
    $sheet.classList.remove('show');
    $sheetBackdrop.classList.remove('show');
    setTimeout(() => {
      $sheet.hidden = true;
      $sheetBackdrop.hidden = true;
      $sheetContent.innerHTML = '';
    }, 320);
  }

  function openInfoSheet() {
    const conv = conversations[activeConvId];
    if (!conv) return;
    openSheet(`
      <div class="sheet-group">
        <div class="sheet-title">${escapeHtml(conv.otherPseudo)}</div>
        <button class="sheet-btn" data-action="export">Exporter (.txt)</button>
        <button class="sheet-btn" data-action="toggle-sound">${soundEnabled ? 'Couper le son' : 'Activer le son'}</button>
      </div>
      <div class="sheet-group">
        <button class="sheet-btn cancel" data-action="cancel">Annuler</button>
      </div>`);
  }

  function handleSheetAction(action) {
    const conv = conversations[activeConvId];
    switch (action) {
      case 'cancel': closeSheet(); break;
      case 'export':
        if (conv) exportConv(conv);
        closeSheet();
        break;
      case 'toggle-sound':
        soundEnabled = !soundEnabled;
        haptic(8);
        if (soundEnabled) playReactionSound();
        showToast(soundEnabled ? 'Son activé' : 'Son coupé');
        closeSheet();
        break;
    }
  }

  function exportConv(conv) {
    const lines = [
      `Conversation avec ${conv.otherPseudo}`,
      `Exporté le ${new Date().toLocaleString('fr-FR')}`,
      '─'.repeat(40), '',
    ];
    conv.messages.forEach(m => {
      const time = new Date(m.ts).toLocaleString('fr-FR');
      lines.push(`[${time}] ${m.from} : ${m.text}`);
      if (m.reaction) lines.push(`   ↳ ${m.reaction}`);
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `messages-${conv.otherPseudo}-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    haptic(8);
  }

  /* =========================================================
     COMPOSER
     ========================================================= */
  function autoScroll(smooth = true) {
    requestAnimationFrame(() => {
      $messages.scrollTo({
        top: $messages.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    });
  }
  function autoResize() {
    $input.style.height = 'auto';
    $input.style.height = Math.min($input.scrollHeight, 120) + 'px';
  }
  function updateSendButton() {
    $send.disabled = $input.value.trim().length === 0;
  }

  /* =========================================================
     LOGOUT
     ========================================================= */
  function logout() {
    if (!confirm('Te déconnecter ?')) return;
    stopPolling();
    clearSession();
    conversations = {};
    activeConvId = null;
    $loginPseudo.value = '';
    $loginCode.value = '';
    $regPseudo.value = '';
    $loginError.hidden = true;
    $regError.hidden = true;
    $authCodeShown.hidden = true;
    $authLogin.hidden = false;
    $authRegister.hidden = true;
    $authTabs.forEach(t => t.classList.toggle('active', t.dataset.tab === 'login'));
    showView('auth');
  }

  /* =========================================================
     BINDINGS
     ========================================================= */
  function bindEvents() {
    bindAuth();

    // Composer
    $input.addEventListener('input', () => { autoResize(); updateSendButton(); });
    $input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });
    $input.addEventListener('focus', () => setTimeout(() => autoScroll(), 300));
    $send.addEventListener('click', sendMessage);

    // Header chat
    $backBtn.addEventListener('click', backToList);
    $infoBtn.addEventListener('click', openInfoSheet);

    // Header liste
    $composeBtn.addEventListener('click', openDirectory);
    $logoutBtn.addEventListener('click', logout);

    // Annuaire
    $dirBack.addEventListener('click', () => showView('list'));
    $dirSearch.addEventListener('input', async () => {
      try {
        const data = await api('users');
        renderDirectory(data.users, $dirSearch.value);
      } catch {}
    });

    // Recherche
    $search.addEventListener('input', () => renderList($search.value));

    // Action sheet
    $sheet.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (btn) handleSheetAction(btn.dataset.action);
    });
    $sheetBackdrop.addEventListener('click', closeSheet);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$sheet.hidden) closeSheet();
    });

    window.addEventListener('resize', () => autoScroll(false));

    bindSwipe();

    // Réveil AudioContext au premier geste
    const wake = () => { getAudio(); document.removeEventListener('pointerdown', wake); };
    document.addEventListener('pointerdown', wake, { once: true });

    // Re-poll quand on revient sur la page
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && session.token) pollUpdates();
    });
  }

  /* =========================================================
     INIT
     ========================================================= */
  async function init() {
    bindEvents();

    if (session.token) {
      try {
        const data = await api('me');
        session.pseudo = data.pseudo;
        saveSession();
        enterApp();
        return;
      } catch (err) {
        if (err.status === 401) clearSession();
      }
    }
    showView('auth');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
