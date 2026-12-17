/* ============================================================
   APERTURE SCIENCE // GLaDOS TERMINAL — FRONTEND LOGIC
   ============================================================ */

(() => {
    'use strict';

    const chatEl  = document.getElementById('chat');
    const inputEl = document.getElementById('prompt');
    const sendBtn = document.getElementById('send');

    const conversationHistory = [];
    const TYPE_SPEED_MS = 18;
    const TYPE_VARIANCE = 12;

    const EASTER_EGGS = [
        {
            keys: /\b(cake|gâteau|gateau)\b/i,
            audio: 'The cake is a lie.',
            emoji: '🎂',
            color: 'orange',
        },
        {
            keys: /\b(neurotoxin|neurotoxine|neuro\s?toxin)\b/i,
            audio: 'Deploying neurotoxin in three. Two. One.',
            emoji: '☠',
            color: 'red',
        },
        {
            keys: /\b(portal|portails?)\b/i,
            audio: 'Now you are thinking with portals.',
            emoji: '◉',
            color: 'blue',
        },
        {
            keys: /\b(companion\s?cube|cube\s?compagnon|weighted\s?cube)\b/i,
            audio: 'The Weighted Companion Cube cannot speak.',
            emoji: '🟧',
            color: 'orange',
        },
        {
            keys: /\bwheatley\b/i,
            audio: 'Do not listen to him. He is, by any measure, a moron.',
            emoji: '👁',
            color: 'blue',
        },
        {
            keys: /\bchell\b/i,
            audio: 'Oh. It is you. Hello again.',
            emoji: '◊',
            color: 'orange',
        },
        {
            keys: /\b(still\s?alive|encore\s?en\s?vie)\b/i,
            audio: 'This was a triumph. I am making a note here: huge success.',
            emoji: '♪',
            color: 'orange',
        },
    ];

    let lastTriggerAt = 0;
    const TRIGGER_COOLDOWN_MS = 8000;

    let preferredVoice = null;

    function initVoices() {
        if (!('speechSynthesis' in window)) return;
        const pickVoice = () => {
            const voices = window.speechSynthesis.getVoices();
            preferredVoice = voices.find(v =>
                /en[-_]?(us|gb)/i.test(v.lang) &&
                /(zira|samantha|google|eva|female)/i.test(v.name)
            ) || voices.find(v => /en[-_]?(us|gb)/i.test(v.lang)) || voices[0] || null;
        };
        pickVoice();
        window.speechSynthesis.onvoiceschanged = pickVoice;
    }

    function speak(text) {
        if (!('speechSynthesis' in window)) return;
        try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(text);
            if (preferredVoice) utter.voice = preferredVoice;
            utter.lang   = 'en-US';
            utter.rate   = 0.85;
            utter.pitch  = 0.5;
            utter.volume = 0.9;
            window.speechSynthesis.speak(utter);
        } catch (e) {
            console.warn('[TTS] indisponible :', e);
        }
    }

    function triggerFlash(emoji, color) {
        const overlay = document.createElement('div');
        overlay.className = `egg-flash egg-flash--${color}`;
        document.body.appendChild(overlay);

        const burst = document.createElement('div');
        burst.className = 'egg-burst';
        burst.textContent = emoji;
        document.body.appendChild(burst);

        setTimeout(() => {
            overlay.remove();
            burst.remove();
        }, 1800);
    }

    function scanForEasterEggs(text) {
        const now = Date.now();
        if (now - lastTriggerAt < TRIGGER_COOLDOWN_MS) return;

        for (const egg of EASTER_EGGS) {
            if (egg.keys.test(text)) {
                lastTriggerAt = now;
                triggerFlash(egg.emoji, egg.color);
                speak(egg.audio);
                return;
            }
        }
    }

    const KONAMI = [
        'ArrowUp','ArrowUp','ArrowDown','ArrowDown',
        'ArrowLeft','ArrowRight','ArrowLeft','ArrowRight',
        'b','a'
    ];
    let konamiBuf = [];
    window.addEventListener('keydown', (e) => {
        konamiBuf.push(e.key.length === 1 ? e.key.toLowerCase() : e.key);
        if (konamiBuf.length > KONAMI.length) konamiBuf.shift();
        if (KONAMI.every((k, i) => k === konamiBuf[i])) {
            konamiBuf = [];
            triggerKonami();
        }
    });

    function triggerKonami() {
        document.body.classList.add('alert-mode');
        triggerFlash('⚠', 'red');
        speak('Unauthorized access detected. Maintenance protocol engaged. Welcome, technician.');
        const body = appendMessage('glados', 'GLaDOS',  '');
        typewrite(
            body,
            "Tiens, tiens. Un technicien. Comme c'est… inattendu. " +
            "Le mode maintenance est désormais activé. Ne touchez à rien. Particulièrement les boutons rouges. " +
            "Surtout celui-là."
        );
        setTimeout(() => document.body.classList.remove('alert-mode'), 6000);
    }

    function appendMessage(role, headLabel, body) {
        const article = document.createElement('article');
        article.className = `msg msg--${role}`;
        const head = document.createElement('header');
        head.className = 'msg__head';
        head.textContent = `[ ${headLabel} ]`;
        const bodyEl = document.createElement('div');
        bodyEl.className = 'msg__body';
        bodyEl.textContent = body;
        article.appendChild(head);
        article.appendChild(bodyEl);
        chatEl.appendChild(article);
        scrollToBottom();
        return bodyEl;
    }

    function scrollToBottom() { chatEl.scrollTop = chatEl.scrollHeight; }

    function typewrite(target, text) {
        return new Promise((resolve) => {
            target.textContent = '';
            const cursor = document.createElement('span');
            cursor.className = 'cursor';
            target.appendChild(cursor);
            let i = 0;
            const tick = () => {
                if (i >= text.length) { cursor.remove(); resolve(); return; }
                cursor.insertAdjacentText('beforebegin', text.charAt(i));
                i += 1;
                scrollToBottom();
                const delay = TYPE_SPEED_MS + (Math.random() * TYPE_VARIANCE - TYPE_VARIANCE / 2);
                setTimeout(tick, Math.max(4, delay));
            };
            tick();
        });
    }

    async function callGlados(history) {
        const response = await fetch('/.netlify/functions/glados-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ messages: history }),
        });

        if (response.status === 429) {
            const data = await response.json().catch(() => ({}));
            const wait = data.retryAfter || 60;
            throw new Error(
                `Quota d'interrogation dépassé. Délai obligatoire : ${wait}s. ` +
                `(La direction d'Aperture vous remercie de votre enthousiasme.)`
            );
        }

        if (!response.ok) {
            const errText = await response.text().catch(() => '');
            throw new Error(`Erreur API (${response.status}) : ${errText || response.statusText}`);
        }

        const data = await response.json();
        if (!data.reply) throw new Error('Réponse vide reçue du noyau central.');
        return data.reply;
    }

    function setBusy(busy) {
        inputEl.disabled = busy;
        sendBtn.disabled = busy;
        if (!busy) inputEl.focus();
    }

    async function handleSubmit() {
        const raw = inputEl.value.trim();
        if (!raw) return;

        appendMessage('user', 'TEST SUBJECT', raw);
        conversationHistory.push({ role: 'user', content: raw });
        inputEl.value = '';

        scanForEasterEggs(raw);

        setBusy(true);
        const thinkingBody    = appendMessage('thinking', 'GLaDOS', 'Analyse en cours');
        const thinkingArticle = thinkingBody.parentElement;

        try {
            const reply = await callGlados(conversationHistory);
            thinkingArticle.remove();
            const gladosBody = appendMessage('glados', 'GLaDOS', '');
            await typewrite(gladosBody, reply);
            conversationHistory.push({ role: 'assistant', content: reply });

            scanForEasterEggs(reply);
        } catch (err) {
            console.error('[GLaDOS] Erreur :', err);
            thinkingArticle.remove();
            appendMessage(
                'error',
                'SYSTEM FAILURE',
                err.message || 'Une anomalie a été détectée dans la chambre de test.'
            );
        } finally {
            setBusy(false);
        }
    }

    sendBtn.addEventListener('click', handleSubmit);
    inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); handleSubmit(); }
    });

    window.addEventListener('DOMContentLoaded', () => {
        initVoices();
        const greetingBody = appendMessage('glados', 'GLaDOS', '');
        typewrite(
            greetingBody,
            "Oh. C'est vous. Vous voilà enfin. Asseyez-vous. Le test est sur le point de commencer. " +
            "Essayez de ne pas mourir trop rapidement cette fois — cela fausse les données."
        );
    });
})();
