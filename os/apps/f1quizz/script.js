/* ============================================
   F1 ULTIMATE QUIZ — GAME LOGIC
   ============================================ */

// ============ CONSTANTES ============
const MODES = {
    FREE: 'free',
    GP: 'grandprix'
};

// 4 sessions = 4 niveaux de difficulté
// (3 + 3 + 2 + 2 = 10 questions au total)
const SESSIONS = [
    { name: 'Q1',     label: 'QUALIFICATIONS', time: 20, count: 3, tier: 'easy',   stars: 1 },
    { name: 'Q2',     label: 'QUALIFICATIONS', time: 15, count: 3, tier: 'medium', stars: 2 },
    { name: 'Q3',     label: 'POLE POSITION',  time: 12, count: 2, tier: 'hard',   stars: 3 },
    { name: 'COURSE', label: 'GRAND PRIX',     time: 10, count: 2, tier: 'expert', stars: 4 }
];

// ============ POOL DE QUESTIONS (50 au total) ============
const QUESTION_POOL = {
    easy: [
        {
            q: "Quel pilote a remporté le Championnat du Monde 2024 ?",
            a: ["Lewis Hamilton", "Charles Leclerc", "Lando Norris", "Max Verstappen"],
            correct: 3,
            cat: "PILOTES",
            exp: "Max Verstappen a décroché son 4ᵉ titre consécutif en 2024."
        },
        {
            q: "Combien de titres de Champion du Monde Lewis Hamilton possède-t-il ?",
            a: ["5", "6", "7", "8"],
            correct: 2,
            cat: "RECORDS",
            exp: "Hamilton est co-recordman avec Schumacher avec 7 titres."
        },
        {
            q: "Quel circuit italien est surnommé « Le Temple de la Vitesse » ?",
            a: ["Imola", "Mugello", "Monza", "Vallelunga"],
            correct: 2,
            cat: "CIRCUITS",
            exp: "Monza tient son surnom de ses immenses lignes droites."
        },
        {
            q: "Combien de pilotes titulaires composent une équipe de F1 ?",
            a: ["1", "2", "3", "4"],
            correct: 1,
            cat: "ÉCURIES",
            exp: "Chaque écurie aligne 2 pilotes titulaires en Grand Prix."
        },
        {
            q: "Quelle couleur emblématique est associée à la Scuderia Ferrari ?",
            a: ["Rouge", "Vert", "Bleu", "Argent"],
            correct: 0,
            cat: "ÉCURIES",
            exp: "Le « Rosso Corsa » est la couleur historique de Ferrari."
        },
        {
            q: "Quel pays accueille le Grand Prix de Spa-Francorchamps ?",
            a: ["France", "Allemagne", "Belgique", "Pays-Bas"],
            correct: 2,
            cat: "CIRCUITS",
            exp: "Spa est niché dans les Ardennes belges."
        },
        {
            q: "Quel drapeau signale la fin d'un Grand Prix ?",
            a: ["Drapeau bleu", "Drapeau jaune", "Drapeau à damier", "Drapeau rouge"],
            correct: 2,
            cat: "HISTOIRE",
            exp: "Le drapeau à damier est agité au passage du vainqueur."
        },
        {
            q: "Quel est le numéro de course historique de Lewis Hamilton ?",
            a: ["1", "7", "44", "99"],
            correct: 2,
            cat: "PILOTES",
            exp: "Hamilton court avec le 44 depuis ses années en karting."
        },
        {
            q: "Quelle écurie est dirigée par Toto Wolff depuis 2013 ?",
            a: ["McLaren", "Williams", "Mercedes", "Aston Martin"],
            correct: 2,
            cat: "ÉCURIES",
            exp: "Toto Wolff est Team Principal et actionnaire de Mercedes."
        },
        {
            q: "Quel pilote néerlandais évolue chez Red Bull Racing ?",
            a: ["Lando Norris", "Max Verstappen", "George Russell", "Oscar Piastri"],
            correct: 1,
            cat: "PILOTES",
            exp: "Verstappen pilote pour Red Bull depuis 2016."
        },
        {
            q: "Que signifie l'acronyme DRS en F1 ?",
            a: ["Drag Reduction System", "Driver Racing System", "Direct Race Speed", "Dual Rear Spoiler"],
            correct: 0,
            cat: "TECHNIQUE",
            exp: "Le DRS ouvre l'aileron arrière pour faciliter les dépassements."
        },
        {
            q: "Combien de points rapporte une victoire en Grand Prix (hors meilleur tour) ?",
            a: ["10", "18", "25", "30"],
            correct: 2,
            cat: "RECORDS",
            exp: "25 points pour le vainqueur depuis la réforme de 2010."
        },
        {
            q: "En quelle année a eu lieu le tout premier Championnat du Monde de F1 ?",
            a: ["1948", "1950", "1955", "1960"],
            correct: 1,
            cat: "HISTOIRE",
            exp: "Premier GP du Championnat : Silverstone, 13 mai 1950."
        },
        {
            q: "Quel circuit britannique accueille traditionnellement le GP de Grande-Bretagne ?",
            a: ["Brands Hatch", "Donington Park", "Silverstone", "Aintree"],
            correct: 2,
            cat: "CIRCUITS",
            exp: "Silverstone a accueilli le tout premier GP du championnat en 1950."
        },
        {
            q: "Quelle écurie est associée historiquement à la couleur papaye orange ?",
            a: ["McLaren", "Renault", "Lotus", "Arrows"],
            correct: 0,
            cat: "ÉCURIES",
            exp: "Le « papaya » est l'identité visuelle iconique de McLaren."
        },
        {
            q: "Quelle écurie a remporté le plus grand nombre de titres Constructeurs ?",
            a: ["Mercedes", "McLaren", "Ferrari", "Williams"],
            correct: 2,
            cat: "RECORDS",
            exp: "Ferrari détient 16 titres Constructeurs, un record absolu."
        }
    ],

    medium: [
        {
            q: "Combien de victoires en Grand Prix Michael Schumacher a-t-il remportées ?",
            a: ["71", "84", "91", "103"],
            correct: 2,
            cat: "RECORDS",
            exp: "91 victoires pour Schumi, dépassé depuis par Hamilton."
        },
        {
            q: "Qui détient le record du nombre de pole positions en F1 ?",
            a: ["Senna", "Schumacher", "Hamilton", "Vettel"],
            correct: 2,
            cat: "RECORDS",
            exp: "Hamilton a dépassé les 100 pole positions, un record stratosphérique."
        },
        {
            q: "Quel pilote a remporté le plus de Grands Prix dans l'histoire ?",
            a: ["Schumacher", "Hamilton", "Verstappen", "Senna"],
            correct: 1,
            cat: "RECORDS",
            exp: "Hamilton a dépassé les 100 victoires en GP."
        },
        {
            q: "Quel pilote a été champion du monde en 2021 ?",
            a: ["Hamilton", "Verstappen", "Bottas", "Pérez"],
            correct: 1,
            cat: "PILOTES",
            exp: "Premier titre de Verstappen, dans la controverse d'Abu Dhabi."
        },
        {
            q: "Quelle est la couleur des pneus tendres (Soft) chez Pirelli ?",
            a: ["Rouge", "Jaune", "Blanc", "Vert"],
            correct: 0,
            cat: "TECHNIQUE",
            exp: "Code couleur Pirelli : Rouge=Soft, Jaune=Medium, Blanc=Hard."
        },
        {
            q: "Quelle est la couleur des pneus pluie intense (Full Wet) chez Pirelli ?",
            a: ["Vert", "Bleu", "Violet", "Noir"],
            correct: 1,
            cat: "TECHNIQUE",
            exp: "Bleu pour les Full Wet, vert pour les Intermédiaires."
        },
        {
            q: "Quel pilote a remporté le titre 2007 chez Ferrari ?",
            a: ["Schumacher", "Massa", "Räikkönen", "Alonso"],
            correct: 2,
            cat: "PILOTES",
            exp: "Dernier titre pilotes Ferrari à ce jour, signé Kimi Räikkönen."
        },
        {
            q: "Quel pilote détient le record du plus grand nombre de GP disputés ?",
            a: ["Schumacher", "Alonso", "Räikkönen", "Barrichello"],
            correct: 1,
            cat: "RECORDS",
            exp: "Alonso a dépassé les 400 départs en Grand Prix."
        },
        {
            q: "En quelle année les moteurs V6 turbo hybrides ont-ils été introduits en F1 ?",
            a: ["2009", "2014", "2017", "2022"],
            correct: 1,
            cat: "TECHNIQUE",
            exp: "Le passage aux Power Units hybrides date de la saison 2014."
        },
        {
            q: "Quelle écurie est présente sans interruption depuis 1950 ?",
            a: ["McLaren", "Ferrari", "Williams", "Renault"],
            correct: 1,
            cat: "HISTOIRE",
            exp: "Ferrari est la seule écurie présente depuis le tout premier championnat."
        },
        {
            q: "Quel virage emblématique de Spa-Francorchamps est suivi du Raidillon ?",
            a: ["Pouhon", "Eau Rouge", "La Source", "Stavelot"],
            correct: 1,
            cat: "CIRCUITS",
            exp: "Eau Rouge enchaîne avec le Raidillon, l'un des passages les plus mythiques au monde."
        },
        {
            q: "Combien de tours composent un Grand Prix de Monaco classique ?",
            a: ["50", "65", "78", "90"],
            correct: 2,
            cat: "CIRCUITS",
            exp: "78 tours sur le tracé de 3,337 km dans les rues de Monte-Carlo."
        },
        {
            q: "Quels pilotes français composaient la line-up Alpine en 2024 ?",
            a: ["Ocon et Hadjar", "Gasly et Doohan", "Ocon et Gasly", "Gasly et Hülkenberg"],
            correct: 2,
            cat: "PILOTES",
            exp: "Esteban Ocon et Pierre Gasly ont formé un duo 100% français en 2024."
        },
        {
            q: "Quel numéro Verstappen portait-il chez Red Bull avant de prendre le 1 ?",
            a: ["3", "33", "11", "55"],
            correct: 1,
            cat: "PILOTES",
            exp: "Le 1 est réservé au champion en titre qui souhaite le porter."
        }
    ],

    hard: [
        {
            q: "Quel pilote français a été quadruple Champion du Monde de F1 ?",
            a: ["Jean Alesi", "Alain Prost", "Jacques Laffite", "Patrick Tambay"],
            correct: 1,
            cat: "PILOTES",
            exp: "Alain Prost, sacré en 1985, 1986, 1989 et 1993."
        },
        {
            q: "Quelle est approximativement la longueur du Circuit de Spa-Francorchamps ?",
            a: ["5,8 km", "6,2 km", "7,0 km", "8,1 km"],
            correct: 2,
            cat: "CIRCUITS",
            exp: "7,004 km, le plus long tracé du calendrier actuel."
        },
        {
            q: "Qui est le plus jeune Champion du Monde de F1 de l'histoire ?",
            a: ["Hamilton", "Vettel", "Verstappen", "Alonso"],
            correct: 1,
            cat: "RECORDS",
            exp: "Sebastian Vettel sacré à 23 ans et 134 jours en 2010."
        },
        {
            q: "Quel pilote a remporté le Grand Prix de Monaco à 6 reprises ?",
            a: ["Graham Hill", "Alain Prost", "Schumacher", "Senna"],
            correct: 3,
            cat: "RECORDS",
            exp: "Senna a triomphé à Monaco en 1987, 89, 90, 91, 92 et 93."
        },
        {
            q: "En quelle année Ayrton Senna est-il décédé sur le circuit d'Imola ?",
            a: ["1992", "1993", "1994", "1995"],
            correct: 2,
            cat: "HISTOIRE",
            exp: "1ᵉʳ mai 1994, l'un des week-ends les plus tragiques du sport."
        },
        {
            q: "Combien de victoires Ayrton Senna a-t-il décrochées en F1 ?",
            a: ["31", "41", "51", "61"],
            correct: 1,
            cat: "RECORDS",
            exp: "41 victoires, en seulement 162 départs."
        },
        {
            q: "Quel pilote a remporté le Championnat 1976 face à Niki Lauda ?",
            a: ["Hunt", "Andretti", "Reutemann", "Scheckter"],
            correct: 0,
            cat: "HISTOIRE",
            exp: "James Hunt, saison immortalisée par le film « Rush »."
        },
        {
            q: "En quelle année le Halo a-t-il été introduit en F1 ?",
            a: ["2016", "2017", "2018", "2019"],
            correct: 2,
            cat: "TECHNIQUE",
            exp: "Le Halo a depuis sauvé plusieurs pilotes (Grosjean, Zhou…)."
        },
        {
            q: "Quelle est la cylindrée des Power Units F1 actuels (depuis 2014) ?",
            a: ["1,6 L", "2,0 L", "2,4 L", "3,0 L"],
            correct: 0,
            cat: "TECHNIQUE",
            exp: "1,6 L V6 turbo hybride : compact, ultra-efficient."
        },
        {
            q: "Quel circuit accueille le célèbre virage 130R ?",
            a: ["Suzuka", "Monza", "Spa", "Interlagos"],
            correct: 0,
            cat: "CIRCUITS",
            exp: "Le 130R, un long gauche pris à plus de 300 km/h à Suzuka."
        }
    ],

    expert: [
        {
            q: "Qui a remporté le tout premier Grand Prix du Championnat du Monde ?",
            a: ["Fangio", "Farina", "Ascari", "Hawthorn"],
            correct: 1,
            cat: "HISTOIRE",
            exp: "Giuseppe Farina, vainqueur à Silverstone le 13 mai 1950."
        },
        {
            q: "Combien de titres pilotes Juan Manuel Fangio a-t-il remportés ?",
            a: ["3", "4", "5", "6"],
            correct: 2,
            cat: "HISTOIRE",
            exp: "Fangio fut sacré 5 fois en 7 ans (51, 54, 55, 56, 57)."
        },
        {
            q: "Quel motoriste équipait les Williams championnes des années 90 ?",
            a: ["Honda", "Ford", "Renault", "Mercedes"],
            correct: 2,
            cat: "HISTOIRE",
            exp: "Williams-Renault a dominé l'ère 1992-1997."
        },
        {
            q: "Quel pilote a établi le record de victoires consécutives (10) en 2023 ?",
            a: ["Hamilton", "Verstappen", "Leclerc", "Pérez"],
            correct: 1,
            cat: "RECORDS",
            exp: "Verstappen, de Miami à Monza : 10 victoires d'affilée."
        },
        {
            q: "Combien de virages compte le tracé moderne du circuit de Suzuka ?",
            a: ["14", "16", "18", "20"],
            correct: 2,
            cat: "CIRCUITS",
            exp: "18 virages sur le seul circuit en forme de 8 du calendrier."
        },
        {
            q: "Quelle est la puissance approximative d'une F1 hybride moderne ?",
            a: ["~600 ch", "~800 ch", "~1000 ch", "~1500 ch"],
            correct: 2,
            cat: "TECHNIQUE",
            exp: "Environ 1000 ch combinés (thermique + ERS)."
        },
        {
            q: "En quelle année a eu lieu le premier Grand Prix d'Arabie Saoudite ?",
            a: ["2019", "2020", "2021", "2022"],
            correct: 2,
            cat: "HISTOIRE",
            exp: "Premier GP saoudien en décembre 2021 sur le tracé de Djeddah."
        },
        {
            q: "Quel pilote a été champion en 1979, dernier titre Ferrari avant Räikkönen ?",
            a: ["Lauda", "Reutemann", "Scheckter", "Villeneuve"],
            correct: 2,
            cat: "HISTOIRE",
            exp: "Jody Scheckter, 28 ans avant le sacre de Räikkönen en 2007."
        },
        {
            q: "Quel pilote a remporté la toute première victoire de l'écurie Alpine en F1 ?",
            a: ["Pierre Gasly", "Fernando Alonso", "Esteban Ocon", "Daniel Ricciardo"],
            correct: 2,
            cat: "PILOTES",
            exp: "Esteban Ocon a offert à Alpine sa 1ʳᵉ victoire en Hongrie 2021."
        },
        {
            q: "Quel pilote britannique a été champion du monde en 1996 ?",
            a: ["Damon Hill", "Mansell", "Coulthard", "Hunt"],
            correct: 0,
            cat: "HISTOIRE",
            exp: "Damon Hill, fils du double champion Graham Hill."
        }
    ]
};

// ============ ÉTAT DU JEU ============
const state = {
    mode: MODES.FREE,
    questions: [],          // questions sélectionnées pour la partie courante
    currentIndex: 0,
    correctCount: 0,
    totalPoints: 0,
    bestLap: null,
    currentStreak: 0,
    maxStreak: 0,
    isAnswered: false,
    timerRaf: null,
    timerStart: 0,
    timerDuration: 0
};

// ============ ÉLÉMENTS DOM ============
const screens = {
    welcome: document.getElementById('welcome-screen'),
    quiz: document.getElementById('quiz-screen'),
    end: document.getElementById('end-screen')
};

const els = {
    startBtn: document.getElementById('start-btn'),
    restartBtn: document.getElementById('restart-btn'),
    modeCards: document.querySelectorAll('.mode-card'),
    modeRecords: document.querySelectorAll('[data-record-for]'),
    currentQ: document.getElementById('current-q'),
    totalQ: document.getElementById('total-q'),
    currentScore: document.getElementById('current-score'),
    streakMeta: document.getElementById('streak-meta'),
    currentStreak: document.getElementById('current-streak'),
    progressFill: document.getElementById('progress-fill'),
    sessionStrip: document.getElementById('session-strip'),
    sessionName: document.getElementById('session-name'),
    sessionLabel: document.getElementById('session-label'),
    chronoBar: document.getElementById('chrono-bar'),
    chronoTime: document.getElementById('chrono-time'),
    categoryBadge: document.getElementById('category-badge'),
    difficultyStars: document.getElementById('difficulty-stars'),
    questionText: document.getElementById('question-text'),
    explanation: document.getElementById('explanation'),
    explanationText: document.getElementById('explanation-text'),
    answersContainer: document.getElementById('answers-container'),
    pointPopup: document.getElementById('point-popup'),
    finalScore: document.getElementById('final-score'),
    endStats: document.getElementById('end-stats'),
    statPoints: document.getElementById('stat-points'),
    statBestlap: document.getElementById('stat-bestlap'),
    statStreak: document.getElementById('stat-streak'),
    recordBanner: document.getElementById('record-banner'),
    endMessage: document.getElementById('end-message'),
    endSub: document.getElementById('end-sub')
};

const LETTERS = ['A', 'B', 'C', 'D'];
const STORAGE_KEY = 'f1quiz.records.v1';
const ANSWER_DELAY = 2000;       // ms avant de passer à la question suivante
const STREAK_BONUS_MULT = 25;    // pts de bonus = streak * 25 (à partir de streak >= 3)

// ============ HELPERS ============
function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function pickRandom(arr, n) {
    return shuffle(arr).slice(0, n);
}

// Mélange les réponses d'une question et reconstruit l'index correct
function shuffleAnswers(question) {
    const indices = shuffle([0, 1, 2, 3]);
    const newAnswers = indices.map(i => question.a[i]);
    const newCorrect = indices.indexOf(question.correct);
    return { ...question, a: newAnswers, correct: newCorrect };
}

function formatNumber(n) {
    return n.toLocaleString('fr-FR');
}

// ============ SÉLECTION DE LA SET DE QUESTIONS ============
function buildQuestionSet() {
    const set = [];
    SESSIONS.forEach(session => {
        const pool = QUESTION_POOL[session.tier];
        const picked = pickRandom(pool, session.count);
        picked.forEach(q => set.push(shuffleAnswers(q)));
    });
    return set;
}

// Renvoie la session correspondant à l'index de la question (0-indexée)
function getSession(idx) {
    let acc = 0;
    for (const s of SESSIONS) {
        if (idx < acc + s.count) return s;
        acc += s.count;
    }
    return SESSIONS[SESSIONS.length - 1];
}

// ============ RECORDS PERSISTANTS ============
function loadRecords() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return {};
        return JSON.parse(raw) || {};
    } catch (e) {
        return {};
    }
}

function saveRecords(records) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (e) {
        // ignore (mode privé Safari par ex.)
    }
}

function updateModeRecordsDisplay() {
    const records = loadRecords();
    els.modeRecords.forEach(el => {
        const mode = el.dataset.recordFor;
        const r = records[mode];
        if (!r) {
            el.hidden = true;
            return;
        }
        let txt = '🏆 ' + r.bestScore + '/10';
        if (mode === MODES.GP && typeof r.bestPoints === 'number') {
            txt += ' · ' + formatNumber(r.bestPoints) + ' PTS';
        }
        el.textContent = txt;
        el.hidden = false;
    });
}

// Renvoie {newScoreRecord, newPointsRecord} pour savoir si on a battu un record
function persistResult(mode, result) {
    const records = loadRecords();
    const prev = records[mode] || {};

    const newScoreRecord = result.correct > (prev.bestScore || 0);
    const newPointsRecord = mode === MODES.GP
        && result.points > (prev.bestPoints || 0);

    const next = {
        bestScore: Math.max(prev.bestScore || 0, result.correct),
        bestStreak: Math.max(prev.bestStreak || 0, result.maxStreak)
    };
    if (mode === MODES.GP) {
        next.bestPoints = Math.max(prev.bestPoints || 0, result.points);
        if (result.bestLap !== null) {
            next.bestLap = prev.bestLap !== undefined && prev.bestLap !== null
                ? Math.min(prev.bestLap, result.bestLap)
                : result.bestLap;
        } else if (prev.bestLap !== undefined) {
            next.bestLap = prev.bestLap;
        }
    }

    records[mode] = next;
    saveRecords(records);

    return { newScoreRecord, newPointsRecord };
}

// ============ NAVIGATION ENTRE ÉCRANS ============
function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[name].classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============ SÉLECTION DU MODE ============
els.modeCards.forEach(card => {
    card.addEventListener('click', () => {
        els.modeCards.forEach(c => {
            c.classList.remove('selected');
            c.setAttribute('aria-checked', 'false');
        });
        card.classList.add('selected');
        card.setAttribute('aria-checked', 'true');
        state.mode = card.dataset.mode;
    });
});

// ============ DÉMARRER LE QUIZ ============
function startQuiz() {
    state.questions = buildQuestionSet();
    state.currentIndex = 0;
    state.correctCount = 0;
    state.totalPoints = 0;
    state.bestLap = null;
    state.currentStreak = 0;
    state.maxStreak = 0;
    state.isAnswered = false;

    els.totalQ.textContent = state.questions.length;
    els.currentScore.textContent = '0';
    updateStreakDisplay();
    els.endStats.hidden = true;
    els.recordBanner.hidden = true;

    showScreen('quiz');
    renderQuestion();
}

// ============ AFFICHER UNE QUESTION ============
function renderQuestion() {
    cancelTimer();
    state.isAnswered = false;
    const q = state.questions[state.currentIndex];
    const session = getSession(state.currentIndex);

    // Compteur de question
    els.currentQ.textContent = state.currentIndex + 1;

    // Barre de progression globale
    const progress = (state.currentIndex / state.questions.length) * 100;
    els.progressFill.style.width = progress + '%';
    els.progressFill.parentElement.setAttribute('aria-valuenow', Math.round(progress));

    // Mode Grand Prix : badge session + chrono
    if (state.mode === MODES.GP) {
        els.sessionStrip.hidden = false;
        els.sessionName.textContent = session.name;
        els.sessionLabel.textContent = session.label;
        startTimer(session.time);
    } else {
        els.sessionStrip.hidden = true;
    }

    // Catégorie + difficulté
    els.categoryBadge.textContent = q.cat;
    els.difficultyStars.textContent = '★'.repeat(session.stars);
    els.difficultyStars.setAttribute('aria-label', `Difficulté ${session.stars}/4`);

    // Texte de la question
    els.questionText.textContent = q.q;

    // Cacher l'explication
    els.explanation.hidden = true;
    els.explanationText.textContent = '';

    // Génération des réponses
    els.answersContainer.innerHTML = '';
    q.a.forEach((answer, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'answer-btn';
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        btn.dataset.index = idx;

        btn.innerHTML = `
            <span class="answer-letter">${LETTERS[idx]}</span>
            <span class="answer-text">${answer}</span>
        `;

        btn.addEventListener('click', () => handleAnswer(btn, idx));
        els.answersContainer.appendChild(btn);
    });
}

function updateStreakDisplay() {
    if (state.currentStreak >= 2) {
        els.streakMeta.hidden = false;
        els.currentStreak.textContent = state.currentStreak;
    } else {
        els.streakMeta.hidden = true;
    }
}

// ============ CHRONOMÈTRE ============
function startTimer(seconds) {
    state.timerStart = performance.now();
    state.timerDuration = seconds * 1000;
    els.chronoBar.classList.remove('low', 'critical');
    els.chronoBar.style.width = '100%';
    els.chronoTime.textContent = seconds.toFixed(1);
    tickTimer();
}

function tickTimer() {
    if (state.isAnswered) return;

    const elapsed = performance.now() - state.timerStart;
    const remaining = Math.max(0, state.timerDuration - elapsed);
    const remainingSec = remaining / 1000;
    const pct = (remaining / state.timerDuration) * 100;

    els.chronoBar.style.width = pct + '%';
    els.chronoTime.textContent = remainingSec.toFixed(1);

    if (remainingSec <= 2) {
        els.chronoBar.classList.add('critical');
        els.chronoBar.classList.remove('low');
    } else if (remainingSec <= 5) {
        els.chronoBar.classList.add('low');
    }

    if (remaining > 0) {
        state.timerRaf = requestAnimationFrame(tickTimer);
    } else {
        handleTimeout();
    }
}

function cancelTimer() {
    if (state.timerRaf) {
        cancelAnimationFrame(state.timerRaf);
        state.timerRaf = null;
    }
}

function getElapsedSec() {
    return (performance.now() - state.timerStart) / 1000;
}

// ============ POINT POPUP ============
function showPointPopup(text) {
    els.pointPopup.textContent = text;
    els.pointPopup.classList.remove('show');
    // force reflow pour relancer l'animation
    void els.pointPopup.offsetWidth;
    els.pointPopup.classList.add('show');
}

// ============ TIMEOUT (fin du chrono) ============
function handleTimeout() {
    if (state.isAnswered) return;
    state.isAnswered = true;
    cancelTimer();

    const q = state.questions[state.currentIndex];
    const buttons = els.answersContainer.querySelectorAll('.answer-btn');
    buttons.forEach(btn => {
        btn.disabled = true;
        const idx = parseInt(btn.dataset.index, 10);
        if (idx === q.correct) btn.classList.add('correct');
        else btn.classList.add('dimmed');
    });

    els.chronoTime.textContent = '0.0';
    els.chronoBar.classList.add('critical');

    // Streak cassé
    state.currentStreak = 0;
    updateStreakDisplay();

    showExplanation(q);

    setTimeout(advance, ANSWER_DELAY);
}

// ============ GÉRER UNE RÉPONSE ============
function handleAnswer(button, selectedIdx) {
    if (state.isAnswered) return;
    state.isAnswered = true;
    cancelTimer();

    const q = state.questions[state.currentIndex];
    const isCorrect = selectedIdx === q.correct;
    const elapsed = getElapsedSec();
    const session = getSession(state.currentIndex);

    // Désactiver tous les boutons et appliquer le feedback visuel
    const buttons = els.answersContainer.querySelectorAll('.answer-btn');
    buttons.forEach(btn => {
        btn.disabled = true;
        const idx = parseInt(btn.dataset.index, 10);

        if (idx === q.correct) {
            btn.classList.add('correct');
        } else if (idx === selectedIdx && !isCorrect) {
            btn.classList.add('wrong');
        } else {
            btn.classList.add('dimmed');
        }
    });

    if (isCorrect) {
        state.correctCount++;
        state.currentStreak++;
        if (state.currentStreak > state.maxStreak) {
            state.maxStreak = state.currentStreak;
        }
        els.currentScore.textContent = state.correctCount;

        let pointsGained;
        if (state.mode === MODES.GP) {
            const remaining = Math.max(0, session.time - elapsed);
            const speedBonus = Math.round(remaining * 10);
            const streakBonus = state.currentStreak >= 3
                ? state.currentStreak * STREAK_BONUS_MULT
                : 0;
            pointsGained = 100 + speedBonus + streakBonus;
            state.totalPoints += pointsGained;

            // Meilleur tour
            if (state.bestLap === null || elapsed < state.bestLap) {
                state.bestLap = elapsed;
            }

            // Popup motivant : "+250 PTS" ou "+250 · COMBO x4"
            let popupText = '+' + formatNumber(pointsGained) + ' PTS';
            if (state.currentStreak >= 3) {
                popupText += ' · COMBO ×' + state.currentStreak;
            }
            showPointPopup(popupText);
        } else {
            pointsGained = 100;
            state.totalPoints += pointsGained;
        }
    } else {
        // Streak cassé
        state.currentStreak = 0;
    }

    updateStreakDisplay();
    showExplanation(q);

    setTimeout(advance, ANSWER_DELAY);
}

// ============ EXPLICATION ============
function showExplanation(q) {
    if (!q.exp) {
        els.explanation.hidden = true;
        return;
    }
    els.explanationText.textContent = q.exp;
    els.explanation.hidden = false;
}

// ============ PASSER À LA SUITE ============
function advance() {
    state.currentIndex++;
    if (state.currentIndex < state.questions.length) {
        renderQuestion();
    } else {
        endQuiz();
    }
}

// ============ FIN DU QUIZ ============
function endQuiz() {
    cancelTimer();
    els.progressFill.style.width = '100%';

    // Persistance + détection record
    const result = {
        correct: state.correctCount,
        points: state.totalPoints,
        maxStreak: state.maxStreak,
        bestLap: state.bestLap
    };
    const recordInfo = persistResult(state.mode, result);
    updateModeRecordsDisplay();

    // Stats détaillées en mode Grand Prix
    if (state.mode === MODES.GP) {
        els.endStats.hidden = false;
        els.statPoints.textContent = '0';
        els.statBestlap.textContent = state.bestLap !== null
            ? state.bestLap.toFixed(2) + 's'
            : '--';
        els.statStreak.textContent = state.maxStreak;
        // Compteur animé sur les points
        animateNumber(els.statPoints, 0, state.totalPoints, 1200, formatNumber);
    } else {
        els.endStats.hidden = true;
    }

    // Bannière record
    const isRecord = recordInfo.newScoreRecord
        || (state.mode === MODES.GP && recordInfo.newPointsRecord);
    els.recordBanner.hidden = !isRecord;

    // Score final animé (de 0 jusqu'au score)
    els.finalScore.textContent = '0';
    animateNumber(els.finalScore, 0, state.correctCount, 1000);

    const { title, sub } = getScoreMessage(state.correctCount, state.mode);
    els.endMessage.textContent = title;
    els.endSub.textContent = sub;

    showScreen('end');
}

// ============ COMPTEUR ANIMÉ ============
function animateNumber(element, from, to, duration, formatter) {
    const start = performance.now();
    function tick(now) {
        const elapsed = now - start;
        const t = Math.min(1, elapsed / duration);
        // ease-out cubic
        const eased = 1 - Math.pow(1 - t, 3);
        const value = Math.round(from + (to - from) * eased);
        element.textContent = formatter ? formatter(value) : value;
        if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}

// ============ MESSAGE PERSONNALISÉ ============
function getScoreMessage(score, mode) {
    const isGP = mode === MODES.GP;

    if (score === 10) {
        return {
            title: "Champion du Monde !",
            sub: isGP
                ? "Performance parfaite sous pression. Vous êtes une légende vivante de la F1."
                : "Sans-faute ! Vous maîtrisez la F1 sur le bout des doigts."
        };
    }
    if (score >= 8) {
        return {
            title: "Sur le Podium !",
            sub: isGP
                ? "Une qualification de haut vol. Le top 3 vous tend les bras."
                : "Une course magistrale. Vous tutoyez les meilleurs."
        };
    }
    if (score >= 6) {
        return {
            title: "Dans les Points",
            sub: isGP
                ? "Top 10 confirmé. Encore quelques dixièmes à gratter pour le podium."
                : "Solide performance. Encore un peu d'entraînement et le podium sera à vous."
        };
    }
    if (score >= 4) {
        return {
            title: "Milieu de Peloton",
            sub: isGP
                ? "Course honorable, mais la pression vous a coûté quelques places."
                : "Vous tenez la route, mais il faudra pousser plus fort pour briller."
        };
    }
    if (score >= 2) {
        return {
            title: "Retour aux Stands",
            sub: isGP
                ? "Le chrono ne vous a pas fait de cadeaux. Quelques tours d'apprentissage s'imposent."
                : "Pas votre meilleur run. Quelques tours d'apprentissage s'imposent."
        };
    }
    return {
        title: "Drapeau Rouge",
        sub: "La course n'a pas tourné en votre faveur. Mais chaque champion a connu ses débuts !"
    };
}

// ============ ÉVÉNEMENTS ============
els.startBtn.addEventListener('click', startQuiz);
els.restartBtn.addEventListener('click', () => {
    showScreen('welcome');
});

// Support clavier : Entrée pour démarrer
document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        if (screens.welcome.classList.contains('active')) {
            startQuiz();
        }
    }
});

// Pause du chrono si l'onglet est masqué
document.addEventListener('visibilitychange', () => {
    if (!screens.quiz.classList.contains('active')) return;
    if (state.mode !== MODES.GP) return;
    if (state.isAnswered) return;

    if (document.hidden) {
        cancelTimer();
    } else {
        const remainingMs = state.timerDuration - (performance.now() - state.timerStart);
        if (remainingMs > 0) {
            state.timerStart = performance.now() - (state.timerDuration - remainingMs);
            tickTimer();
        } else {
            handleTimeout();
        }
    }
});

// ============ INIT ============
updateModeRecordsDisplay();
