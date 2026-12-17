/* ===================================================================
   ABLETON AI — Front-end logic
   - Communique avec /.netlify/functions/aybleton-chat (qui appelle Groq)
   - Streaming SSE
   - Persistance localStorage
   =================================================================== */

const SYSTEM_PROMPT = `Tu es Ableton AI, un producteur de musique électronique expert et un formateur certifié Ableton. Ton but est d'aider l'utilisateur à créer une track de A à Z. Tu dois être clair, concis, et utiliser le vocabulaire technique précis d'Ableton Live (Clip, Session View, Arrangement View, Operator, Wavetable, EQ Eight, Return Tracks, Macros, etc.). Ne donne jamais toutes les étapes d'un coup. Demande toujours à l'utilisateur son niveau, son genre musical cible, et guide-le étape par étape (ex: 1. Kick/Bass, 2. Drums, 3. Sound Design, 4. Arrangement, 5. Mixage). Pose-lui des questions pour valider chaque étape avant de passer à la suivante. Réponds toujours en français. Utilise le markdown pour structurer (titres, listes, **gras** pour les termes importants, \`code\` pour les noms de devices/paramètres).`;

const STORAGE_KEY = 'ableton-ai-history';
const MAX_HISTORY = 40; // garde les 40 derniers messages

// ---------- DOM ----------
const $chat       = document.getElementById('chat-scroll');
const $input      = document.getElementById('user-input');
const $send       = document.getElementById('send-btn');
const $reset      = document.getElementById('reset-btn');
const $status     = document.getElementById('status-text');
const $msgCount   = document.getElementById('msg-count');
const $tokenInfo  = document.getElementById('token-info');
const $led        = document.querySelector('.led-dot');
const $stepsList  = document.getElementById('steps-list');

// ---------- State ----------
let history = loadHistory();
let isStreaming = false;

// ---------- Boot ----------
function init() {
  // Restaure les messages affichés depuis history
  if (history.length > 0) {
    $chat.innerHTML = '';
    history.forEach(m => appendMessage(m.role, m.content, false));
  }
  updateMsgCount();
  bindEvents();
  $input.focus();
}

function bindEvents() {
  $send.addEventListener('click', handleSend);

  $input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });

  $input.addEventListener('input', () => {
    // auto-resize
    $input.style.height = 'auto';
    $input.style.height = Math.min($input.scrollHeight, 140) + 'px';
  });

  $reset.addEventListener('click', () => {
    if (confirm('Démarrer une nouvelle session ? L\'historique sera effacé.')) {
      history = [];
      saveHistory();
      $chat.innerHTML = '';
      appendMessage('assistant', "Nouvelle session. Dis-moi ton **niveau**, ton **genre** cible et ton **BPM** pour démarrer.", false);
      history.push({ role: 'assistant', content: "Nouvelle session. Dis-moi ton **niveau**, ton **genre** cible et ton **BPM** pour démarrer." });
      saveHistory();
      updateMsgCount();
    }
  });

  // Quick prompts
  document.querySelectorAll('.browser-item.quick').forEach(item => {
    item.addEventListener('click', () => {
      const prompt = item.getAttribute('data-prompt');
      if (prompt && !isStreaming) {
        $input.value = prompt;
        handleSend();
      }
    });
  });

  // Steps highlighting (purement visuel pour l'instant)
  document.querySelectorAll('.browser-item[data-step]').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.browser-item[data-step]').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      const step = item.getAttribute('data-step');
      const labels = {
        'setup': 'Setup initial du projet : BPM, tempo, scène, key',
        'kick-bass': 'Étape Kick & Bass — fondations de la track',
        'drums': 'Étape Drums — hats, claps, percussions',
        'sound-design': 'Étape Sound Design — leads, pads, FX',
        'arrangement': 'Étape Arrangement — passage en Arrangement View',
        'mixing': 'Étape Mixing — EQ Eight, Compressor, Return Tracks',
        'mastering': 'Étape Mastering — Glue Compressor, Limiter'
      };
      if (!isStreaming) {
        $input.value = `On passe à l'étape: ${labels[step]}. Guide-moi.`;
        $input.focus();
      }
    });
  });
}

// ---------- Send ----------
async function handleSend() {
  const text = $input.value.trim();
  if (!text || isStreaming) return;

  // Ajoute message user
  appendMessage('user', text, false);
  history.push({ role: 'user', content: text });
  saveHistory();
  updateMsgCount();

  $input.value = '';
  $input.style.height = 'auto';
  setStreaming(true);

  // Bulle assistant vide qu'on va remplir au fil du stream
  const aiBubble = appendMessage('assistant', '', true);
  const $body = aiBubble.querySelector('.msg-body');
  $body.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';

  // Construit le payload : on garde système + N derniers messages
  const trimmed = history.slice(-MAX_HISTORY);
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...trimmed
  ];

  try {
    const resp = await fetch('/.netlify/functions/aybleton-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages })
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`API ${resp.status}: ${errText}`);
    }

    // Streaming SSE
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let fullText = '';
    let buffer = '';
    $body.innerHTML = ''; // remove typing indicator

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // Parse SSE (chunks séparés par \n\n)
      const lines = buffer.split('\n');
      buffer = lines.pop(); // garde la dernière ligne partielle

      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        if (!data) continue;
        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices?.[0]?.delta?.content || '';
          if (delta) {
            fullText += delta;
            $body.innerHTML = marked.parse(fullText);
            scrollToBottom();
          }
        } catch (e) {
          // ignore les chunks non-JSON
        }
      }
    }

    // Sauvegarde
    history.push({ role: 'assistant', content: fullText });
    saveHistory();
    updateMsgCount();

  } catch (err) {
    console.error(err);
    $body.innerHTML = `<p style="color:#E04545;"><strong>Erreur:</strong> ${escapeHtml(err.message)}</p><p style="font-size:11px;color:#888;">Vérifie que la fonction Netlify est démarrée (<code>netlify dev</code>) et que <code>GROQ_API_KEY</code> est configurée.</p>`;
    $led.classList.add('error');
    setTimeout(() => $led.classList.remove('error'), 3000);
  } finally {
    setStreaming(false);
    $input.focus();
  }
}

// ---------- UI Helpers ----------
function appendMessage(role, content, isStreamingBubble) {
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + (role === 'user' ? 'msg-user' : 'msg-ai');

  const author = document.createElement('div');
  author.className = 'msg-author';
  author.textContent = role === 'user' ? 'You' : 'Ableton AI';

  const body = document.createElement('div');
  body.className = 'msg-body';
  if (isStreamingBubble) {
    body.innerHTML = '';
  } else if (role === 'assistant') {
    body.innerHTML = marked.parse(content);
  } else {
    body.textContent = content;
  }

  wrap.appendChild(author);
  wrap.appendChild(body);
  $chat.appendChild(wrap);
  scrollToBottom();
  return wrap;
}

function scrollToBottom() {
  $chat.scrollTop = $chat.scrollHeight;
}

function setStreaming(state) {
  isStreaming = state;
  $send.disabled = state;
  $input.disabled = state;
  if (state) {
    $status.textContent = 'Streaming…';
    $tokenInfo.textContent = 'streaming';
    $led.classList.add('busy');
  } else {
    $status.textContent = 'Idle';
    $tokenInfo.textContent = 'ready';
    $led.classList.remove('busy');
  }
}

function updateMsgCount() {
  $msgCount.textContent = `${history.length} message${history.length > 1 ? 's' : ''}`;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// ---------- Persistence ----------
function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
function saveHistory() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch (e) {
    console.warn('Save failed:', e);
  }
}

// ---------- Configure marked ----------
marked.setOptions({
  breaks: true,
  gfm: true
});

// ---------- Go ----------
init();
