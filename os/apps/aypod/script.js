/* ======================================================================
   iPod Classic 6G - Web Edition v1.3
   Adds: Artist/Album browse, Photos, Brick game, Stopwatch, Equalizer,
         Repeat/Shuffle, Volume scroll, Hold switch, Click sound toggle,
         Brightness, On-The-Go playlist
   ====================================================================== */
(function () {
    'use strict';

    /* ====================  DOM  ==================== */
    const $ = (id) => document.getElementById(id);
    const ipod3d        = $('ipod3d');
    const ipod          = $('ipod');
    const screenEl      = $('screen');
    const topTitle      = $('topTitle');
    const playIndicator = $('playIndicator');
    const holdIcon      = $('holdIcon');

    const menuView      = $('menuView');
    const menuList      = $('menuList');
    const albumArt      = $('albumArt');
    const defaultCover  = $('defaultCover');
    const previewTint   = $('previewTint');

    const npView        = $('npView');
    const npTint        = $('npTint');
    const npTrackNum    = $('npTrackNum');
    const npStatus      = $('npStatus');
    const npAlbumArt    = $('npAlbumArt');
    const npDefaultCover= $('npDefaultCover');
    const npTitle       = $('npTitle');
    const npArtist      = $('npArtist');
    const npAlbum       = $('npAlbum');
    const npCurrent     = $('npCurrent');
    const npRemaining   = $('npRemaining');
    const npBarFill     = $('npBarFill');
    const npModeBadge   = $('npModeBadge');

    const npOverlay     = $('npOverlay');
    const npOverlayLabel= $('npOverlayLabel');
    const npOverlayFill = $('npOverlayFill');

    const videoView     = $('videoView');
    const videoPlayer   = $('videoPlayer');
    const videoOverlay  = $('videoOverlay');
    const videoCurrent  = $('videoCurrent');
    const videoRemaining= $('videoRemaining');
    const videoBarFill  = $('videoBarFill');

    const vizView       = $('vizView');
    const vizCanvas     = $('vizCanvas');

    const quizView      = $('quizView');
    const quizHeader    = $('quizHeader');
    const quizTimerFill = $('quizTimerFill');
    const quizOptions   = $('quizOptions');
    const quizScoreEl   = $('quizScore');

    const photoView     = $('photoView');
    const photoImg      = $('photoImg');
    const photoCaption  = $('photoCaption');

    const gameView      = $('gameView');
    const gameCanvas    = $('gameCanvas');
    const gameOverlay   = $('gameOverlay');
    const gameOverlayTitle = $('gameOverlayTitle');
    const gameOverlayText  = $('gameOverlayText');

    const stopwatchView = $('stopwatchView');
    const swDisplay     = $('swDisplay');
    const swLaps        = $('swLaps');

    const engravingOverlay = $('engravingOverlay');
    const engravingInput   = $('engravingInput');
    const engravingSave    = $('engravingSave');
    const engravingCancel  = $('engravingCancel');

    const backEngraving = $('backEngraving');
    const backFlipBtn   = $('backFlipBtn');

    const wheel         = $('wheel');
    const centerBtn     = $('centerBtn');
    const audioInput    = $('audioInput');
    const videoInput    = $('videoInput');
    const photoInput    = $('photoInput');

    const coverFlow     = $('coverFlow');
    const cfStage       = $('cfStage');
    const cfTitle       = $('cfTitle');
    const cfArtist      = $('cfArtist');
    const cfClose       = $('cfClose');

    /* ====================  STATE  ==================== */
    const state = {
        view: 'menu',
        prevView: 'menu',
        menuStack: [],
        currentMenu: 'main',
        selectedIndex: 0,

        songs: [],
        currentSongIndex: -1,
        playQueue: null,        // for artist/album/playlist contexts
        videos: [],
        currentVideoIndex: -1,
        photos: [],
        currentPhotoIndex: -1,
        isPlaying: false,

        cfIndex: 0,
        cfItems: [],

        quiz: null,
        game: null,             // brick game state
        stopwatch: null,        // sw state

        // Browse contexts
        currentArtist: null,
        currentAlbum: null,

        // Now Playing wheel mode
        npMode: 'volume',       // 'volume' | 'scrub'

        aboutTaps: 0,
        aboutTapAt: 0,
        lastShakeAt: 0
    };

    /* ====================  SETTINGS  ==================== */
    const SETTINGS_KEY = 'ipod_settings_v2';
    const settings = Object.assign({
        color: 'silver',
        nightMode: false,
        engraving: '',
        sleepMinutes: 0,
        shakeEnabled: false,
        u2: false,
        // v1.3 additions
        eqPreset: 'off',
        brightness: 100,
        clickSound: true,
        holdSwitch: false,
        repeatMode: 'off',      // off | one | all
        shuffleMode: false,
        onTheGo: [],            // array of song ids
        volume: 1.0
    }, loadSettings());

    function loadSettings() {
        try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); }
        catch (_) { return {}; }
    }
    function saveSettings() {
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (_) {}
    }

    /* ====================  IndexedDB  ==================== */
    const DB_NAME = 'iPodLibrary';
    const DB_VERSION = 2;
    let _db = null;

    function idbOpen() {
        return new Promise((resolve, reject) => {
            if (_db) return resolve(_db);
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('songs'))  db.createObjectStore('songs',  { keyPath: 'id' });
                if (!db.objectStoreNames.contains('videos')) db.createObjectStore('videos', { keyPath: 'id' });
                if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
            };
            req.onsuccess = () => { _db = req.result; resolve(_db); };
            req.onerror   = () => reject(req.error);
        });
    }
    async function idbPut(store, record) {
        try {
            const db = await idbOpen();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(store, 'readwrite');
                tx.objectStore(store).put(record);
                tx.oncomplete = () => resolve();
                tx.onerror    = () => reject(tx.error);
            });
        } catch (_) {}
    }
    async function idbGetAll(store) {
        try {
            const db = await idbOpen();
            return new Promise((resolve) => {
                const tx = db.transaction(store, 'readonly');
                const req = tx.objectStore(store).getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror   = () => resolve([]);
            });
        } catch (_) { return []; }
    }
    async function idbClear(store) {
        try {
            const db = await idbOpen();
            return new Promise((resolve) => {
                const tx = db.transaction(store, 'readwrite');
                tx.objectStore(store).clear();
                tx.oncomplete = () => resolve();
                tx.onerror    = () => resolve();
            });
        } catch (_) {}
    }

    /* ====================  AUDIO CONTEXT + EQ  ==================== */
    const audio = new Audio();
    audio.preload = 'metadata';

    let audioCtx = null;
    let mediaSource = null;
    let analyser = null;
    let eqLow = null, eqMid = null, eqHigh = null;

    // EQ presets: { low, mid, high } in dB (low-shelf, peaking, high-shelf)
    const EQ_PRESETS = {
        off:        { low: 0,  mid: 0,  high: 0  },
        rock:       { low: 5,  mid: 0,  high: 4  },
        pop:        { low: 2,  mid: 3,  high: 2  },
        jazz:       { low: 3,  mid: 0,  high: 2  },
        classique:  { low: 0,  mid: 0,  high: 3  },
        bass:       { low: 8,  mid: 0,  high: 0  },
        vocal:      { low: -2, mid: 4,  high: 0  },
        dance:      { low: 6,  mid: -2, high: 4  }
    };
    const EQ_LABELS = {
        off: 'Off', rock: 'Rock', pop: 'Pop', jazz: 'Jazz',
        classique: 'Classique', bass: 'Bass Booster',
        vocal: 'Vocal Booster', dance: 'Dance'
    };

    function ensureAudioCtx() {
        if (!audioCtx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) audioCtx = new Ctx();
        }
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
        return audioCtx;
    }
    function setupAudioGraph() {
        if (mediaSource) return;
        const ctx = ensureAudioCtx();
        if (!ctx) return;
        try {
            mediaSource = ctx.createMediaElementSource(audio);
            eqLow  = ctx.createBiquadFilter(); eqLow.type  = 'lowshelf';  eqLow.frequency.value  = 250;
            eqMid  = ctx.createBiquadFilter(); eqMid.type  = 'peaking';   eqMid.frequency.value  = 1000; eqMid.Q.value = 0.7;
            eqHigh = ctx.createBiquadFilter(); eqHigh.type = 'highshelf'; eqHigh.frequency.value = 4000;
            analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.8;
            mediaSource.connect(eqLow).connect(eqMid).connect(eqHigh).connect(analyser).connect(ctx.destination);
            applyEqPreset();
        } catch (e) {}
    }
    function applyEqPreset() {
        if (!eqLow) return;
        const p = EQ_PRESETS[settings.eqPreset] || EQ_PRESETS.off;
        eqLow.gain.value  = p.low;
        eqMid.gain.value  = p.mid;
        eqHigh.gain.value = p.high;
    }

    function playTick() {
        if (!settings.clickSound) return;
        const ctx = ensureAudioCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(2200, now);
        osc.frequency.exponentialRampToValueAtTime(900, now + 0.018);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.06, now + 0.001);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.03);
    }

    /* ====================  BROWSE HELPERS  ==================== */
    function getArtistsList() {
        const map = new Map();
        state.songs.forEach((s, i) => {
            const k = s.artist || 'Artiste inconnu';
            if (!map.has(k)) map.set(k, []);
            map.get(k).push(i);
        });
        return Array.from(map.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([name, idxs]) => ({ name, idxs }));
    }
    function getAlbumsList(artistFilter = null) {
        const map = new Map();
        state.songs.forEach((s, i) => {
            if (artistFilter && (s.artist || 'Artiste inconnu') !== artistFilter) return;
            const album = s.album || 'Album inconnu';
            const artist = s.artist || 'Artiste inconnu';
            const k = artist + '|||' + album;
            if (!map.has(k)) map.set(k, { artist, album, idxs: [] });
            map.get(k).idxs.push(i);
        });
        return Array.from(map.values()).sort((a, b) => a.album.localeCompare(b.album));
    }

    /* ====================  MENUS  ==================== */
    const menus = {
        main: {
            title: 'iPod',
            items: () => [
                { label: 'Musique',                action: () => navigateTo('music') },
                { label: 'Vidéos',                 action: () => navigateTo('videos') },
                { label: 'Photos',                 action: () => navigateTo('photos') },
                { label: 'Extras',                 action: () => navigateTo('extras') },
                { label: 'Réglages',               action: () => navigateTo('settings') },
                { label: 'Mélanger les morceaux',  action: () => shuffleAll() },
                { label: 'En cours de lecture',    action: () => showNowPlaying() },
                { label: 'À propos',               action: () => navigateTo('about') }
            ]
        },
        music: {
            title: 'Musique',
            items: () => [
                { label: 'Tous les morceaux',      action: () => navigateTo('songs') },
                { label: 'Artistes',               action: () => navigateTo('artists') },
                { label: 'Albums',                 action: () => navigateTo('albums') },
                { label: 'Listes de lecture',      action: () => navigateTo('playlists') },
                { label: 'Mélanger les morceaux',  action: () => shuffleAll() },
                { label: 'Importer des musiques',  action: () => audioInput.click() }
            ]
        },
        songs: {
            title: 'Morceaux',
            items: () => {
                if (state.songs.length === 0) {
                    return [{ label: '(aucun morceau)', action: () => audioInput.click() }];
                }
                return state.songs.map((s, i) => ({
                    label: s.title || s.name,
                    action: () => playSong(i, state.songs.map((_, k) => k)),
                    longAction: () => addToOnTheGo(s.id)
                }));
            }
        },
        artists: {
            title: 'Artistes',
            items: () => {
                const list = getArtistsList();
                if (list.length === 0) return [{ label: '(aucun artiste)', action: () => audioInput.click() }];
                return list.map(a => ({
                    label: a.name,
                    action: () => { state.currentArtist = a.name; navigateTo('artistAlbums'); }
                }));
            }
        },
        artistAlbums: {
            title: () => state.currentArtist || 'Artiste',
            items: () => {
                if (!state.currentArtist) return [];
                const albums = getAlbumsList(state.currentArtist);
                const allIdxs = albums.reduce((acc, a) => acc.concat(a.idxs), []);
                const items = [
                    { label: 'Tous les morceaux', action: () => playSong(allIdxs[0], allIdxs) }
                ];
                albums.forEach(a => {
                    items.push({
                        label: a.album,
                        action: () => { state.currentAlbum = a.album; navigateTo('albumSongs'); }
                    });
                });
                return items;
            }
        },
        albums: {
            title: 'Albums',
            items: () => {
                const list = getAlbumsList();
                if (list.length === 0) return [{ label: '(aucun album)', action: () => audioInput.click() }];
                return list.map(a => ({
                    label: a.album + (a.artist !== 'Artiste inconnu' ? ' — ' + a.artist : ''),
                    action: () => {
                        state.currentArtist = a.artist;
                        state.currentAlbum = a.album;
                        navigateTo('albumSongs');
                    }
                }));
            }
        },
        albumSongs: {
            title: () => state.currentAlbum || 'Album',
            items: () => {
                const idxs = state.songs.map((s, i) => i)
                    .filter(i => {
                        const s = state.songs[i];
                        const matchAlbum = (s.album || 'Album inconnu') === state.currentAlbum;
                        const matchArtist = !state.currentArtist || (s.artist || 'Artiste inconnu') === state.currentArtist;
                        return matchAlbum && matchArtist;
                    });
                if (idxs.length === 0) return [{ label: '(aucun morceau)', action: () => {} }];
                return idxs.map(i => ({
                    label: state.songs[i].title || state.songs[i].name,
                    action: () => playSong(i, idxs),
                    longAction: () => addToOnTheGo(state.songs[i].id)
                }));
            }
        },
        playlists: {
            title: 'Listes de lecture',
            items: () => [
                { label: 'On-The-Go (' + (settings.onTheGo || []).length + ')', action: () => navigateTo('onTheGo') },
                { label: 'Effacer On-The-Go', action: () => clearOnTheGo() }
            ]
        },
        onTheGo: {
            title: 'On-The-Go',
            items: () => {
                const ids = settings.onTheGo || [];
                const idxs = ids.map(id => state.songs.findIndex(s => s.id === id)).filter(i => i >= 0);
                if (idxs.length === 0) {
                    return [{ label: '(playlist vide — appui long sur un morceau)', action: () => {} }];
                }
                return idxs.map(i => ({
                    label: state.songs[i].title || state.songs[i].name,
                    action: () => playSong(i, idxs)
                }));
            }
        },
        videos: {
            title: 'Vidéos',
            items: () => [
                { label: 'Toutes les vidéos',      action: () => navigateTo('videoList') },
                { label: 'Importer des vidéos',    action: () => videoInput.click() }
            ]
        },
        videoList: {
            title: 'Vidéos',
            items: () => {
                if (state.videos.length === 0) {
                    return [{ label: '(aucune vidéo)', action: () => videoInput.click() }];
                }
                return state.videos.map((v, i) => ({
                    label: v.name,
                    action: () => playVideo(i)
                }));
            }
        },
        photos: {
            title: 'Photos',
            items: () => [
                { label: 'Photothèque',            action: () => navigateTo('photoList') },
                { label: 'Diaporama',              action: () => startSlideshow() },
                { label: 'Importer des photos',    action: () => photoInput.click() }
            ]
        },
        photoList: {
            title: 'Photothèque',
            items: () => {
                if (state.photos.length === 0) {
                    return [{ label: '(aucune photo)', action: () => photoInput.click() }];
                }
                return state.photos.map((p, i) => ({
                    label: p.name,
                    action: () => viewPhoto(i)
                }));
            }
        },
        extras: {
            title: 'Extras',
            items: () => [
                { label: 'Visualiseur',                            action: () => openVisualizer() },
                { label: 'Music Quiz',                             action: () => startQuiz() },
                { label: 'Jeux',                                   action: () => navigateTo('games') },
                { label: 'Horloge',                                action: () => navigateTo('clock') },
                { label: (settings.shakeEnabled ? '☑' : '☐') + ' Secouer pour shuffle',
                  action: () => toggleShake() }
            ]
        },
        games: {
            title: 'Jeux',
            items: () => [
                { label: 'Brick',                                  action: () => startBrick() },
                { label: 'Music Quiz',                             action: () => startQuiz() }
            ]
        },
        clock: {
            title: 'Horloge',
            items: () => [
                { label: 'Chronomètre',                            action: () => openStopwatch() },
                { label: 'Heure : ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
                  action: () => render() }
            ]
        },
        settings: {
            title: 'Réglages',
            items: () => [
                { label: 'Couleur',                                action: () => navigateTo('colors') },
                { label: 'Égaliseur (' + EQ_LABELS[settings.eqPreset] + ')',
                  action: () => navigateTo('equalizer') },
                { label: (settings.nightMode ? '☑' : '☐') + ' Mode Nuit',
                  action: () => toggleNightMode() },
                { label: 'Luminosité (' + settings.brightness + '%)',
                  action: () => navigateTo('brightness') },
                { label: (settings.clickSound ? '☑' : '☐') + ' Clic molette',
                  action: () => toggleClickSound() },
                { label: (settings.holdSwitch ? '☑' : '☐') + ' Verrou (Hold)',
                  action: () => toggleHold() },
                { label: 'Veille' + sleepLabel(),                  action: () => navigateTo('sleep') },
                { label: 'Gravure personnalisée',                  action: () => showEngravingDialog() },
                { label: 'Voir le dos',                            action: () => flipIpod() },
                { label: 'Effacer la bibliothèque',                action: () => clearLibrary() }
            ]
        },
        colors: {
            title: 'Couleur',
            items: () => [
                { label: '● Argent', action: () => setColor('silver') },
                { label: '● Or',     action: () => setColor('gold')   },
                { label: '● Bleu',   action: () => setColor('blue')   },
                { label: '● Rose',   action: () => setColor('pink')   },
                { label: '● Vert',   action: () => setColor('green')  }
            ]
        },
        equalizer: {
            title: 'Égaliseur',
            items: () => Object.keys(EQ_PRESETS).map(k => ({
                label: (settings.eqPreset === k ? '● ' : '   ') + EQ_LABELS[k],
                action: () => setEqPreset(k)
            }))
        },
        brightness: {
            title: 'Luminosité',
            items: () => [25, 50, 75, 100].map(v => ({
                label: (settings.brightness === v ? '● ' : '   ') + v + ' %',
                action: () => setBrightness(v)
            }))
        },
        sleep: {
            title: 'Veille',
            items: () => [0, 15, 30, 60].map(m => ({
                label: (settings.sleepMinutes === m ? '● ' : '   ') + (m === 0 ? 'Désactivée' : m + ' minutes'),
                action: () => setSleep(m)
            }))
        },
        about: {
            title: 'À propos',
            items: () => [
                { label: 'iPod Web Edition', action: () => aboutTap() },
                { label: 'Version 1.3',      action: () => {} },
                { label: 'Morceaux : ' + state.songs.length,  action: () => {} },
                { label: 'Vidéos : '   + state.videos.length, action: () => {} },
                { label: 'Photos : '   + state.photos.length, action: () => {} },
                { label: settings.u2 ? 'U2 Edition activée' : '', action: () => {} }
            ].filter(x => x.label !== '')
        }
    };

    function sleepLabel() {
        if (!settings.sleepMinutes) return '';
        return ` (${settings.sleepMinutes} min)`;
    }
    function getCurrentItems() { return menus[state.currentMenu].items(); }
    function getCurrentTitle() {
        const t = menus[state.currentMenu].title;
        return typeof t === 'function' ? t() : t;
    }

    /* ====================  RENDER  ==================== */
    function render() {
        const v = state.view;
        menuView.classList.toggle('active',  v === 'menu');
        npView.classList.toggle('active',    v === 'now-playing');
        videoView.classList.toggle('active', v === 'video');
        vizView.classList.toggle('active',   v === 'viz');
        quizView.classList.toggle('active',  v === 'quiz');
        photoView.classList.toggle('active', v === 'photo');
        gameView.classList.toggle('active',  v === 'game');
        stopwatchView.classList.toggle('active', v === 'stopwatch');

        if (v === 'menu') {
            const items = getCurrentItems();
            topTitle.textContent = getCurrentTitle();
            if (state.selectedIndex >= items.length) state.selectedIndex = Math.max(0, items.length - 1);

            menuList.innerHTML = '';
            items.forEach((item, i) => {
                const li = document.createElement('li');
                if (i === state.selectedIndex) li.classList.add('selected');
                const lbl = document.createElement('span');
                lbl.className = 'label';
                lbl.textContent = item.label;
                const arr = document.createElement('span');
                arr.className = 'arrow';
                arr.textContent = '›';
                li.appendChild(lbl); li.appendChild(arr);
                menuList.appendChild(li);
            });
            const sel = menuList.querySelector('.selected');
            if (sel) sel.scrollIntoView({ block: 'nearest' });
            updatePreview();
        } else if (v === 'now-playing') {
            topTitle.textContent = 'En lecture';
            updateNowPlaying();
        } else if (v === 'video') {
            const vid = state.videos[state.currentVideoIndex];
            topTitle.textContent = vid ? vid.name : 'Vidéo';
        } else if (v === 'viz') {
            topTitle.textContent = 'Visualiseur';
        } else if (v === 'quiz') {
            topTitle.textContent = 'Music Quiz';
        } else if (v === 'photo') {
            topTitle.textContent = 'Photos';
        } else if (v === 'game') {
            topTitle.textContent = 'Brick';
        } else if (v === 'stopwatch') {
            topTitle.textContent = 'Chronomètre';
        }

        updatePlayIndicator();
        updateHoldIcon();
    }

    function updatePreview() {
        // Photo thumb when in photoList
        if (state.currentMenu === 'photoList' && state.photos.length > 0) {
            const p = state.photos[state.selectedIndex];
            if (p && (p.thumb || p.url)) {
                albumArt.src = p.thumb || p.url;
                albumArt.classList.add('show');
                defaultCover.classList.add('hidden');
                previewTint.classList.remove('active');
                return;
            }
        }
        // Video thumb when browsing videos
        if (state.currentMenu === 'videoList' && state.videos.length > 0) {
            const v = state.videos[state.selectedIndex];
            if (v && v.thumb) {
                albumArt.src = v.thumb;
                albumArt.classList.add('show');
                defaultCover.classList.add('hidden');
                applyCoverColor(albumArt, previewTint);
                return;
            }
            albumArt.classList.remove('show');
            albumArt.removeAttribute('src');
            defaultCover.classList.remove('hidden');
            previewTint.classList.remove('active');
            return;
        }
        const song = state.songs[state.currentSongIndex];
        if (song && song.art) {
            albumArt.src = song.art;
            albumArt.classList.add('show');
            defaultCover.classList.add('hidden');
            applyCoverColor(albumArt, previewTint);
        } else {
            albumArt.classList.remove('show');
            albumArt.removeAttribute('src');
            defaultCover.classList.remove('hidden');
            previewTint.classList.remove('active');
        }
    }

    function updateNowPlaying() {
        const song = state.songs[state.currentSongIndex];
        if (!song) {
            npTitle.textContent = '—'; npArtist.textContent = '—'; npAlbum.textContent = '—';
            npAlbumArt.classList.remove('show');
            npAlbumArt.removeAttribute('src');
            npDefaultCover.classList.remove('hidden');
            npTrackNum.textContent = '0 sur 0';
            npStatus.innerHTML = '';
            npTint.style.background = 'transparent';
            npModeBadge.textContent = '';
            return;
        }
        npTitle.textContent  = song.title  || song.name;
        npArtist.textContent = song.artist || 'Artiste inconnu';
        npAlbum.textContent  = song.album  || 'Album inconnu';
        const queue = state.playQueue || state.songs.map((_, k) => k);
        const positionInQueue = queue.indexOf(state.currentSongIndex);
        npTrackNum.textContent = `${positionInQueue + 1} sur ${queue.length}`;

        // Status icons (shuffle, repeat)
        const shuffleHtml = `<span class="nps ${settings.shuffleMode ? '' : 'dim'}" title="Aléatoire">⤮</span>`;
        const repeatGlyph = settings.repeatMode === 'one' ? '🔂' : '🔁';
        const repeatHtml = `<span class="nps ${settings.repeatMode === 'off' ? 'dim' : ''}" title="Répétition">${repeatGlyph}</span>`;
        npStatus.innerHTML = shuffleHtml + repeatHtml;

        // EQ badge
        npModeBadge.textContent = settings.eqPreset !== 'off'
            ? 'EQ : ' + EQ_LABELS[settings.eqPreset]
            : (state.npMode === 'scrub' ? 'Mode défilement' : '');

        if (song.art) {
            npAlbumArt.src = song.art;
            npAlbumArt.classList.add('show');
            npDefaultCover.classList.add('hidden');
            applyCoverColor(npAlbumArt, npTint);
        } else {
            npAlbumArt.classList.remove('show');
            npAlbumArt.removeAttribute('src');
            npDefaultCover.classList.remove('hidden');
            npTint.style.background = 'transparent';
        }
    }

    function updatePlayIndicator() {
        if (state.view === 'video') {
            playIndicator.classList.add('show');
            playIndicator.textContent = videoPlayer.paused ? '❙❙' : '▶';
            return;
        }
        if (state.currentSongIndex < 0) {
            playIndicator.classList.remove('show');
            return;
        }
        playIndicator.classList.add('show');
        playIndicator.textContent = state.isPlaying ? '▶' : '❙❙';
    }
    function updateHoldIcon() {
        if (settings.holdSwitch) holdIcon.removeAttribute('hidden');
        else holdIcon.setAttribute('hidden', '');
    }

    /* ====================  COLORTHIEF  ==================== */
    function applyCoverColor(imgEl, tintEl) {
        if (!window.ColorThief || !imgEl.src) {
            tintEl.classList.remove('active');
            return;
        }
        const apply = () => {
            try {
                const ct = new ColorThief();
                const palette = ct.getPalette(imgEl, 3);
                if (!palette || !palette[0]) return;
                const [r1,g1,b1] = palette[0];
                const [r2,g2,b2] = palette[1] || palette[0];
                tintEl.style.background =
                    `radial-gradient(circle at 50% 30%,` +
                    ` rgba(${r1},${g1},${b1},.55) 0%,` +
                    ` rgba(${r2},${g2},${b2},.35) 55%,` +
                    ` rgba(0,0,0,.85) 100%)`;
                tintEl.classList.add('active');
            } catch (_) {}
        };
        if (imgEl.complete && imgEl.naturalWidth > 0) apply();
        else imgEl.addEventListener('load', apply, { once: true });
    }

    /* ====================  NAVIGATION  ==================== */
    function navigateTo(menuName) {
        state.menuStack.push({ name: state.currentMenu, selectedIndex: state.selectedIndex });
        state.currentMenu = menuName;
        state.selectedIndex = 0;
        playTick();
        render();
    }
    function back() {
        if (state.view === 'video')        { videoPlayer.pause(); state.view = 'menu'; playTick(); render(); return; }
        if (state.view === 'viz')          { state.view = 'menu'; playTick(); render(); return; }
        if (state.view === 'quiz')         { endQuiz(); return; }
        if (state.view === 'coverflow')    { return; }
        if (state.view === 'now-playing')  { state.view = 'menu'; playTick(); render(); return; }
        if (state.view === 'photo')        { state.view = 'menu'; playTick(); render(); return; }
        if (state.view === 'game')         { endBrick(); return; }
        if (state.view === 'stopwatch')    { closeStopwatch(); return; }
        if (state.menuStack.length === 0) return;
        const prev = state.menuStack.pop();
        state.currentMenu = prev.name;
        state.selectedIndex = prev.selectedIndex;
        playTick(); render();
    }
    function moveSelection(delta) {
        if (state.view === 'coverflow') {
            if (state.cfItems.length === 0) return;
            state.cfIndex = Math.max(0, Math.min(state.cfItems.length - 1, state.cfIndex + delta));
            playTick();
            renderCoverFlow();
            return;
        }
        if (state.view === 'video') {
            if (videoPlayer.duration) {
                const seek = videoPlayer.currentTime + delta * 3;
                videoPlayer.currentTime = Math.max(0, Math.min(videoPlayer.duration, seek));
                showVideoOverlay();
            }
            return;
        }
        if (state.view === 'now-playing') {
            if (state.npMode === 'volume') {
                const v = Math.max(0, Math.min(1, audio.volume + delta * 0.04));
                audio.volume = v;
                settings.volume = v;
                saveSettings();
                showNpOverlay('Volume', v);
            } else {
                if (audio.duration) {
                    const seek = audio.currentTime + delta * 2;
                    audio.currentTime = Math.max(0, Math.min(audio.duration, seek));
                    showNpOverlay('Défilement', audio.currentTime / audio.duration);
                }
            }
            playTick();
            return;
        }
        if (state.view === 'photo') {
            if (state.photos.length === 0) return;
            const next = (state.currentPhotoIndex + delta + state.photos.length) % state.photos.length;
            viewPhoto(next);
            return;
        }
        if (state.view === 'game') {
            if (state.game) state.game.paddleDx = delta * 18;
            return;
        }
        if (state.view === 'quiz' && state.quiz) {
            const next = (state.quiz.selected + delta + 4) % 4;
            state.quiz.selected = next;
            playTick();
            renderQuiz();
            return;
        }
        if (state.view === 'viz' || state.view === 'stopwatch') return;

        const items = getCurrentItems();
        if (items.length === 0) return;
        const next = Math.max(0, Math.min(items.length - 1, state.selectedIndex + delta));
        if (next !== state.selectedIndex) {
            state.selectedIndex = next;
            playTick();
            render();
        }
    }
    function selectCurrent() {
        if (state.view === 'coverflow') {
            const it = state.cfItems[state.cfIndex];
            if (it) {
                const idx = state.songs.indexOf(it.song);
                if (idx >= 0) playSong(idx, state.songs.map((_, k) => k));
            }
            return;
        }
        if (state.view === 'quiz') { quizConfirm(); return; }
        if (state.view !== 'menu') return;
        const items = getCurrentItems();
        const item = items[state.selectedIndex];
        if (item && item.action) { playTick(); item.action(); }
    }

    /* ====================  COLOR / NIGHT / U2  ==================== */
    function setColor(color) {
        if (color === 'u2') settings.u2 = true;
        else { settings.color = color; settings.u2 = false; }
        const effective = settings.u2 ? 'u2' : settings.color;
        ipod.dataset.color = effective;
        ipod3d.classList.toggle('u2', settings.u2);
        document.querySelectorAll('.color-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.color === settings.color && !settings.u2);
        });
        saveSettings();
    }
    document.querySelectorAll('.color-btn').forEach(btn => {
        btn.addEventListener('click', () => setColor(btn.dataset.color));
    });
    function toggleNightMode() {
        settings.nightMode = !settings.nightMode;
        screenEl.classList.toggle('night', settings.nightMode);
        saveSettings(); render();
    }

    /* ====================  EQ / BRIGHTNESS / CLICK SOUND / HOLD  ==================== */
    function setEqPreset(preset) {
        settings.eqPreset = preset;
        applyEqPreset();
        saveSettings();
        render();
    }
    function setBrightness(v) {
        settings.brightness = v;
        document.documentElement.style.setProperty('--screen-brightness', (v / 100).toString());
        saveSettings();
        render();
    }
    function toggleClickSound() {
        settings.clickSound = !settings.clickSound;
        saveSettings();
        if (settings.clickSound) playTick();
        render();
    }
    function toggleHold() {
        settings.holdSwitch = !settings.holdSwitch;
        saveSettings();
        render();
    }
    // Tap on hold icon to unlock
    holdIcon.addEventListener('click', () => {
        if (settings.holdSwitch) {
            settings.holdSwitch = false;
            saveSettings();
            render();
        }
    });

    /* ====================  ENGRAVING / FLIP / SLEEP / CLEAR  ==================== */
    function showEngravingDialog() {
        engravingInput.value = settings.engraving || '';
        engravingOverlay.classList.add('active');
        setTimeout(() => engravingInput.focus(), 100);
    }
    engravingSave.addEventListener('click', () => {
        settings.engraving = (engravingInput.value || '').trim().slice(0, 40);
        saveSettings();
        if (settings.u2) updateBackForU2();
        else backEngraving.textContent = settings.engraving;
        engravingOverlay.classList.remove('active');
    });
    engravingCancel.addEventListener('click', () => engravingOverlay.classList.remove('active'));

    function flipIpod() { ipod3d.classList.toggle('flipped'); }
    backFlipBtn.addEventListener('click', () => ipod3d.classList.remove('flipped'));

    let sleepTimerHandle = null;
    function setSleep(minutes) {
        settings.sleepMinutes = minutes;
        saveSettings();
        if (sleepTimerHandle) { clearTimeout(sleepTimerHandle); sleepTimerHandle = null; }
        if (minutes > 0) {
            sleepTimerHandle = setTimeout(() => {
                if (!audio.paused) { audio.pause(); state.isPlaying = false; updatePlayIndicator(); }
                if (!videoPlayer.paused) videoPlayer.pause();
            }, minutes * 60 * 1000);
        }
        playTick(); render();
    }

    async function clearLibrary() {
        if (!confirm('Effacer toute la bibliothèque (musiques, vidéos et photos) ?')) return;
        await idbClear('songs');
        await idbClear('videos');
        await idbClear('photos');
        state.songs.forEach(s => { try { URL.revokeObjectURL(s.url); if (s.art) URL.revokeObjectURL(s.art); } catch (_) {} });
        state.videos.forEach(v => { try { URL.revokeObjectURL(v.url); if (v.thumb) URL.revokeObjectURL(v.thumb); } catch (_) {} });
        state.photos.forEach(p => { try { URL.revokeObjectURL(p.url); if (p.thumb) URL.revokeObjectURL(p.thumb); } catch (_) {} });
        state.songs = []; state.videos = []; state.photos = [];
        state.currentSongIndex = -1; state.currentVideoIndex = -1; state.currentPhotoIndex = -1;
        settings.onTheGo = []; saveSettings();
        if (!audio.paused) audio.pause();
        if (!videoPlayer.paused) videoPlayer.pause();
        rebuildCoverFlowItems();
        render();
    }

    /* ====================  AUDIO IMPORT  ==================== */
    audioInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const startIndex = state.songs.length;
        for (const file of files) {
            const id = 's_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
            const url = URL.createObjectURL(file);
            const name = file.name.replace(/\.[^/.]+$/, '');
            const song = { id, file, url, name, title: name, artist: '', album: '', art: null, artBlob: null };
            state.songs.push(song);
            idbPut('songs', { id, blob: file, name, title: song.title, artist: '', album: '', art: null });
            readId3(song);
        }
        audioInput.value = '';
        state.menuStack = [{ name: 'main', selectedIndex: 0 }, { name: 'music', selectedIndex: 0 }];
        state.currentMenu = 'songs';
        state.selectedIndex = startIndex;
        state.view = 'menu';
        rebuildCoverFlowItems();
        render();
    });
    function readId3(song) {
        if (!window.jsmediatags) return;
        try {
            window.jsmediatags.read(song.file, {
                onSuccess: (tag) => {
                    const t = tag.tags || {};
                    if (t.title)  song.title  = t.title;
                    if (t.artist) song.artist = t.artist;
                    if (t.album)  song.album  = t.album;
                    if (t.picture) {
                        try {
                            const { data, format } = t.picture;
                            const u8 = new Uint8Array(data);
                            const blob = new Blob([u8], { type: format || 'image/jpeg' });
                            song.artBlob = blob;
                            song.art = URL.createObjectURL(blob);
                        } catch (_) {}
                    }
                    idbPut('songs', {
                        id: song.id, blob: song.file,
                        name: song.name, title: song.title, artist: song.artist, album: song.album,
                        art: song.artBlob || null
                    });
                    if (state.currentMenu === 'songs' && state.view === 'menu') render();
                    if (state.songs[state.currentSongIndex] === song) {
                        updateNowPlaying(); updatePreview();
                    }
                    rebuildCoverFlowItems();
                },
                onError: () => {}
            });
        } catch (_) {}
    }

    /* ====================  VIDEO IMPORT  ==================== */
    videoInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const startIndex = state.videos.length;
        for (const file of files) {
            const id = 'v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
            const url = URL.createObjectURL(file);
            const name = file.name.replace(/\.[^/.]+$/, '');
            const video = { id, file, url, name, thumb: null, thumbBlob: null, duration: 0 };
            state.videos.push(video);
            idbPut('videos', { id, blob: file, name, thumb: null });
            extractVideoThumbnail(url).then(({ thumbBlob, thumb, duration }) => {
                video.thumb = thumb;
                video.thumbBlob = thumbBlob;
                video.duration = duration;
                idbPut('videos', { id, blob: file, name, thumb: thumbBlob });
                if (state.currentMenu === 'videoList' && state.view === 'menu') render();
            });
        }
        videoInput.value = '';
        state.menuStack = [{ name: 'main', selectedIndex: 0 }, { name: 'videos', selectedIndex: 0 }];
        state.currentMenu = 'videoList';
        state.selectedIndex = startIndex;
        state.view = 'menu';
        render();
    });
    function extractVideoThumbnail(url) {
        return new Promise((resolve) => {
            const v = document.createElement('video');
            v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.src = url;
            let settled = false;
            const cleanup = () => { try { v.removeAttribute('src'); v.load(); } catch (_) {} };
            const finish = (thumbBlob, duration) => {
                if (settled) return;
                settled = true;
                cleanup();
                resolve({
                    thumbBlob,
                    thumb: thumbBlob ? URL.createObjectURL(thumbBlob) : null,
                    duration: duration || 0
                });
            };
            v.addEventListener('loadedmetadata', () => {
                const target = Math.min(1, (v.duration || 2) / 4);
                try { v.currentTime = target; } catch (_) { finish(null, v.duration); }
            });
            v.addEventListener('seeked', () => {
                try {
                    const c = document.createElement('canvas');
                    const ratio = (v.videoHeight && v.videoWidth) ? (v.videoHeight / v.videoWidth) : 1;
                    c.width = 240; c.height = Math.round(240 * ratio);
                    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
                    c.toBlob(blob => finish(blob, v.duration), 'image/jpeg', 0.85);
                } catch (_) { finish(null, v.duration); }
            });
            v.addEventListener('error', () => finish(null, 0));
            setTimeout(() => finish(null, v.duration || 0), 6000);
        });
    }

    /* ====================  PHOTO IMPORT  ==================== */
    photoInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const startIndex = state.photos.length;
        for (const file of files) {
            const id = 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
            const url = URL.createObjectURL(file);
            const name = file.name.replace(/\.[^/.]+$/, '');
            const photo = { id, file, url, name, thumb: null, thumbBlob: null };
            state.photos.push(photo);
            idbPut('photos', { id, blob: file, name, thumb: null });
            extractPhotoThumbnail(file).then(({ thumbBlob, thumb }) => {
                photo.thumb = thumb;
                photo.thumbBlob = thumbBlob;
                idbPut('photos', { id, blob: file, name, thumb: thumbBlob });
                if (state.currentMenu === 'photoList' && state.view === 'menu') render();
            });
        }
        photoInput.value = '';
        state.menuStack = [{ name: 'main', selectedIndex: 0 }, { name: 'photos', selectedIndex: 0 }];
        state.currentMenu = 'photoList';
        state.selectedIndex = startIndex;
        state.view = 'menu';
        render();
    });
    function extractPhotoThumbnail(file) {
        return new Promise((resolve) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            const finish = (thumbBlob) => resolve({
                thumbBlob,
                thumb: thumbBlob ? URL.createObjectURL(thumbBlob) : null
            });
            img.onload = () => {
                try {
                    const c = document.createElement('canvas');
                    const max = 240;
                    const ratio = img.naturalWidth > img.naturalHeight
                        ? max / img.naturalWidth : max / img.naturalHeight;
                    c.width = Math.round(img.naturalWidth * ratio);
                    c.height = Math.round(img.naturalHeight * ratio);
                    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                    c.toBlob(blob => { URL.revokeObjectURL(url); finish(blob); }, 'image/jpeg', 0.8);
                } catch (_) { URL.revokeObjectURL(url); finish(null); }
            };
            img.onerror = () => { URL.revokeObjectURL(url); finish(null); };
            img.src = url;
        });
    }

    /* ====================  AUDIO PLAYBACK  ==================== */
    function playSong(index, queue = null) {
        if (index < 0 || index >= state.songs.length) return;
        ensureAudioCtx();
        setupAudioGraph();
        if (!videoPlayer.paused) videoPlayer.pause();
        state.currentSongIndex = index;
        if (queue) state.playQueue = queue;
        const song = state.songs[index];
        audio.src = song.url;
        audio.volume = settings.volume;
        const p = audio.play(); if (p && p.catch) p.catch(() => {});
        state.isPlaying = true;
        showNowPlaying();
    }
    function togglePlayAudio() {
        if (state.currentSongIndex < 0) {
            if (state.songs.length > 0) playSong(0);
            return;
        }
        if (audio.paused) { audio.play().catch(() => {}); state.isPlaying = true; }
        else              { audio.pause(); state.isPlaying = false; }
        updatePlayIndicator();
    }
    function nextSong() {
        const queue = state.playQueue || state.songs.map((_, k) => k);
        if (queue.length === 0) return;
        if (settings.shuffleMode) {
            playSong(queue[Math.floor(Math.random() * queue.length)], queue);
            return;
        }
        const pos = queue.indexOf(state.currentSongIndex);
        const nextPos = pos + 1;
        if (nextPos >= queue.length) {
            if (settings.repeatMode === 'all') playSong(queue[0], queue);
            else { audio.pause(); state.isPlaying = false; updatePlayIndicator(); }
        } else {
            playSong(queue[nextPos], queue);
        }
    }
    function prevSong() {
        const queue = state.playQueue || state.songs.map((_, k) => k);
        if (queue.length === 0) return;
        if (audio.currentTime > 3 && !audio.paused) { audio.currentTime = 0; return; }
        const pos = queue.indexOf(state.currentSongIndex);
        const prevPos = pos - 1;
        if (prevPos < 0) playSong(queue[queue.length - 1], queue);
        else playSong(queue[prevPos], queue);
    }
    function shuffleAll() {
        if (state.songs.length === 0) return;
        const all = state.songs.map((_, k) => k);
        playSong(all[Math.floor(Math.random() * all.length)], all);
    }
    function shuffleSong() { shuffleAll(); }
    function showNowPlaying() {
        if (state.currentSongIndex < 0) return;
        state.view = 'now-playing';
        state.npMode = 'volume';
        render();
    }
    function fmtTime(s) {
        if (!isFinite(s) || s < 0) return '0:00';
        const m = Math.floor(s / 60), sec = Math.floor(s % 60);
        return `${m}:${sec.toString().padStart(2, '0')}`;
    }
    audio.addEventListener('timeupdate', () => {
        if (audio.duration) {
            npCurrent.textContent   = fmtTime(audio.currentTime);
            npRemaining.textContent = '-' + fmtTime(audio.duration - audio.currentTime);
            npBarFill.style.width   = (audio.currentTime / audio.duration * 100) + '%';
        }
    });
    audio.addEventListener('ended', () => {
        if (state.view === 'quiz') { quizTimeout(); return; }
        if (settings.repeatMode === 'one') {
            audio.currentTime = 0;
            audio.play().catch(() => {});
            return;
        }
        nextSong();
    });
    audio.addEventListener('play',  () => { state.isPlaying = true;  updatePlayIndicator(); });
    audio.addEventListener('pause', () => { state.isPlaying = false; updatePlayIndicator(); });

    /* ====================  NP OVERLAY (volume / scrub) ==================== */
    let npOverlayTimer = null;
    function showNpOverlay(label, ratio) {
        npOverlayLabel.textContent = label;
        npOverlayFill.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%';
        npOverlay.classList.add('show');
        clearTimeout(npOverlayTimer);
        npOverlayTimer = setTimeout(() => npOverlay.classList.remove('show'), 1400);
    }

    /* ====================  ON-THE-GO  ==================== */
    function addToOnTheGo(songId) {
        if (!songId) return;
        const list = settings.onTheGo || [];
        if (list.includes(songId)) return;
        list.push(songId);
        settings.onTheGo = list;
        saveSettings();
        // Quick visual feedback via top title flash
        const orig = topTitle.textContent;
        topTitle.textContent = '✓ Ajouté à On-The-Go';
        setTimeout(() => { topTitle.textContent = orig; }, 900);
    }
    function clearOnTheGo() {
        if (!confirm('Vider la playlist On-The-Go ?')) return;
        settings.onTheGo = [];
        saveSettings();
        render();
    }

    /* ====================  REPEAT / SHUFFLE TOGGLES (via NP)  ==================== */
    function cycleRepeat() {
        const order = ['off', 'all', 'one'];
        const idx = order.indexOf(settings.repeatMode);
        settings.repeatMode = order[(idx + 1) % order.length];
        saveSettings();
        showNpOverlay('Répéter : ' + (settings.repeatMode === 'off' ? 'Off' : settings.repeatMode === 'one' ? 'Un' : 'Tout'), 1);
        if (state.view === 'now-playing') updateNowPlaying();
    }
    function toggleShuffle() {
        settings.shuffleMode = !settings.shuffleMode;
        saveSettings();
        showNpOverlay('Aléatoire : ' + (settings.shuffleMode ? 'On' : 'Off'), 1);
        if (state.view === 'now-playing') updateNowPlaying();
    }

    /* ====================  VIDEO PLAYBACK  ==================== */
    function playVideo(index) {
        if (index < 0 || index >= state.videos.length) return;
        ensureAudioCtx();
        if (!audio.paused) { audio.pause(); state.isPlaying = false; }
        state.currentVideoIndex = index;
        state.view = 'video';
        const v = state.videos[index];
        videoPlayer.src = v.url;
        videoPlayer.currentTime = 0;
        const p = videoPlayer.play(); if (p && p.catch) p.catch(() => {});
        showVideoOverlay();
        render();
    }
    function togglePlayVideo() {
        if (videoPlayer.paused) videoPlayer.play().catch(() => {});
        else                    videoPlayer.pause();
        showVideoOverlay(); updatePlayIndicator();
    }
    function nextVideo() {
        if (state.videos.length === 0) return;
        playVideo((state.currentVideoIndex + 1) % state.videos.length);
    }
    function prevVideo() {
        if (state.videos.length === 0) return;
        if (videoPlayer.currentTime > 3 && !videoPlayer.paused) { videoPlayer.currentTime = 0; return; }
        playVideo((state.currentVideoIndex - 1 + state.videos.length) % state.videos.length);
    }
    let overlayTimer = null;
    function showVideoOverlay() {
        videoOverlay.classList.add('show');
        clearTimeout(overlayTimer);
        overlayTimer = setTimeout(() => videoOverlay.classList.remove('show'), 2200);
    }
    videoPlayer.addEventListener('timeupdate', () => {
        if (videoPlayer.duration) {
            videoCurrent.textContent   = fmtTime(videoPlayer.currentTime);
            videoRemaining.textContent = '-' + fmtTime(videoPlayer.duration - videoPlayer.currentTime);
            videoBarFill.style.width   = (videoPlayer.currentTime / videoPlayer.duration * 100) + '%';
        }
    });
    videoPlayer.addEventListener('ended', nextVideo);
    videoPlayer.addEventListener('play',  () => { showVideoOverlay(); updatePlayIndicator(); });
    videoPlayer.addEventListener('pause', () => { showVideoOverlay(); updatePlayIndicator(); });

    /* ====================  PHOTO VIEWER  ==================== */
    function viewPhoto(index) {
        if (index < 0 || index >= state.photos.length) return;
        state.currentPhotoIndex = index;
        state.view = 'photo';
        const p = state.photos[index];
        photoImg.src = p.url;
        photoCaption.textContent = `${index + 1} / ${state.photos.length} — ${p.name}`;
        render();
    }
    let slideshowHandle = null;
    function startSlideshow() {
        if (state.photos.length === 0) { alert('Importez d\'abord des photos.'); return; }
        viewPhoto(0);
        if (slideshowHandle) clearInterval(slideshowHandle);
        slideshowHandle = setInterval(() => {
            if (state.view !== 'photo') { clearInterval(slideshowHandle); slideshowHandle = null; return; }
            const next = (state.currentPhotoIndex + 1) % state.photos.length;
            viewPhoto(next);
        }, 3500);
    }

    /* ====================  VISUALIZER  ==================== */
    let vizRAF = null;
    function openVisualizer() {
        if (state.songs.length === 0) { alert('Importez d\'abord de la musique.'); return; }
        if (state.currentSongIndex < 0) { playSong(0); }
        else if (audio.paused) { audio.play().catch(() => {}); }
        setupAudioGraph();
        state.view = 'viz';
        render();
        startVisualizerLoop();
    }
    function startVisualizerLoop() {
        if (!analyser) return;
        const ctx = vizCanvas.getContext('2d');
        const buf = new Uint8Array(analyser.frequencyBinCount);

        const loop = () => {
            if (state.view !== 'viz') { vizRAF = null; return; }
            // Auto-resize each frame (cheap, fixes orientation changes)
            const dpr = window.devicePixelRatio || 1;
            const w = vizCanvas.offsetWidth * dpr;
            const h = vizCanvas.offsetHeight * dpr;
            if (vizCanvas.width !== w || vizCanvas.height !== h) {
                vizCanvas.width = w; vizCanvas.height = h;
            }
            analyser.getByteFrequencyData(buf);
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, vizCanvas.width, vizCanvas.height);
            const bars = 48;
            const step = Math.floor(buf.length / bars);
            const bw = vizCanvas.width / bars;
            for (let i = 0; i < bars; i++) {
                let sum = 0;
                for (let j = 0; j < step; j++) sum += buf[i * step + j];
                const v = (sum / step) / 255;
                const hh = v * vizCanvas.height * 0.95;
                const hue = 200 + (i / bars) * 140;
                const grad = ctx.createLinearGradient(0, vizCanvas.height - hh, 0, vizCanvas.height);
                grad.addColorStop(0, `hsl(${hue}, 90%, 65%)`);
                grad.addColorStop(1, `hsl(${hue}, 90%, 30%)`);
                ctx.fillStyle = grad;
                ctx.fillRect(i * bw + 1, vizCanvas.height - hh, bw - 2, hh);
            }
            vizRAF = requestAnimationFrame(loop);
        };
        loop();
    }

    /* ====================  COVER FLOW  ==================== */
    function rebuildCoverFlowItems() {
        const seen = new Set();
        const items = [];
        state.songs.forEach(s => {
            const key = (s.album || s.title || s.name) + '|' + (s.artist || '');
            if (seen.has(key)) return;
            seen.add(key);
            items.push({
                song: s,
                title: s.album || s.title || s.name,
                artist: s.artist || 'Artiste inconnu',
                art: s.art
            });
        });
        state.cfItems = items;
        if (state.cfIndex >= items.length) state.cfIndex = Math.max(0, items.length - 1);
        rebuildCoverFlowDOM();
    }
    function rebuildCoverFlowDOM() {
        cfStage.innerHTML = '';
        state.cfItems.forEach((item, i) => {
            const cover = document.createElement('div');
            cover.className = 'cf-cover';
            if (item.art) {
                const img = document.createElement('img');
                img.src = item.art;
                cover.appendChild(img);
            } else {
                const def = document.createElement('div');
                def.className = 'cf-default';
                def.textContent = '♪';
                cover.appendChild(def);
            }
            cover.addEventListener('click', () => {
                if (state.cfIndex === i) {
                    const idx = state.songs.indexOf(item.song);
                    if (idx >= 0) playSong(idx, state.songs.map((_, k) => k));
                } else {
                    state.cfIndex = i;
                    renderCoverFlow();
                }
            });
            cfStage.appendChild(cover);
        });
        renderCoverFlow();
    }
    function renderCoverFlow() {
        const items = state.cfItems;
        const idx = state.cfIndex;
        if (items.length === 0) {
            cfTitle.textContent  = 'Aucune pochette';
            cfArtist.textContent = 'Importez de la musique';
            return;
        }
        Array.from(cfStage.children).forEach((cover, i) => {
            const off = i - idx;
            const abs = Math.abs(off);
            const visible = abs <= 4;
            cover.style.opacity = visible ? Math.max(0, 1 - abs * 0.2) : 0;
            cover.style.zIndex  = String(100 - abs);
            cover.style.pointerEvents = visible ? 'auto' : 'none';
            const tx = off * 32;
            const tz = abs === 0 ? 0 : -180;
            const ry = off === 0 ? 0 : (off > 0 ? -55 : 55);
            const sc = abs === 0 ? 1 : 0.78;
            cover.style.transform =
                `translate(-50%, -50%) translateX(${tx}%) translateZ(${tz}px) rotateY(${ry}deg) scale(${sc})`;
            cover.style.left = '50%';
            cover.style.top  = '50%';
        });
        const it = items[idx];
        cfTitle.textContent  = it.title;
        cfArtist.textContent = it.artist;
    }
    cfClose.addEventListener('click', () => {});

    let cfTouch = null;
    cfStage.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        cfTouch = { x: e.touches[0].clientX, idx: state.cfIndex, moved: false };
    }, { passive: true });
    cfStage.addEventListener('touchmove', (e) => {
        if (!cfTouch) return;
        const dx = e.touches[0].clientX - cfTouch.x;
        if (Math.abs(dx) > 8) cfTouch.moved = true;
        const stageW = cfStage.offsetWidth;
        const newIdx = Math.round(cfTouch.idx - dx / (stageW * 0.18));
        const clamped = Math.max(0, Math.min(state.cfItems.length - 1, newIdx));
        if (clamped !== state.cfIndex) {
            state.cfIndex = clamped;
            renderCoverFlow();
        }
    }, { passive: true });
    cfStage.addEventListener('touchend', () => { cfTouch = null; });

    const landscapeMQ = window.matchMedia('(orientation: landscape) and (max-height: 500px)');
    function handleOrientation() {
        if (landscapeMQ.matches) {
            rebuildCoverFlowItems();
            if (state.view !== 'coverflow') {
                state.prevView = state.view === 'coverflow' ? 'menu' : state.view;
                state.view = 'coverflow';
                render();
            }
        } else {
            if (state.view === 'coverflow') {
                state.view = state.prevView && state.prevView !== 'coverflow' ? state.prevView : 'menu';
                render();
            }
        }
    }
    landscapeMQ.addEventListener
        ? landscapeMQ.addEventListener('change', handleOrientation)
        : landscapeMQ.addListener(handleOrientation);

    /* ====================  MUSIC QUIZ  ==================== */
    function startQuiz() {
        if (state.songs.length < 4) { alert('Il faut au moins 4 morceaux pour jouer.'); return; }
        state.quiz = { round: 0, score: 0, target: null, options: [], selected: 0, deadline: 0, raf: null };
        state.view = 'quiz';
        render();
        quizNextRound();
    }
    function quizNextRound() {
        if (!state.quiz) return;
        if (state.quiz.round >= 5) {
            quizHeader.textContent = `Score final : ${state.quiz.score} / 5`;
            quizOptions.innerHTML = '<li>Appuyez sur MENU pour revenir</li>';
            return;
        }
        state.quiz.round++;
        const targetIdx = Math.floor(Math.random() * state.songs.length);
        const target = state.songs[targetIdx];
        const pool = state.songs.map((_, i) => i).filter(i => i !== targetIdx);
        const distractors = [];
        while (distractors.length < 3 && pool.length > 0) {
            const r = Math.floor(Math.random() * pool.length);
            distractors.push(state.songs[pool[r]]); pool.splice(r, 1);
        }
        const options = [target, ...distractors];
        for (let i = options.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [options[i], options[j]] = [options[j], options[i]];
        }
        state.quiz.target  = target;
        state.quiz.options = options;
        state.quiz.selected = 0;
        state.quiz.deadline = Date.now() + 15000;

        ensureAudioCtx();
        setupAudioGraph();
        audio.src = target.url;
        audio.currentTime = (target.file && target.file.size > 1024 * 200) ? Math.random() * 5 : 0;
        audio.play().catch(() => {});
        state.isPlaying = true;
        state.currentSongIndex = state.songs.indexOf(target);
        renderQuiz();
        if (state.quiz.raf) cancelAnimationFrame(state.quiz.raf);
        const tick = () => {
            if (!state.quiz || state.view !== 'quiz') return;
            const remaining = state.quiz.deadline - Date.now();
            quizTimerFill.style.width = Math.max(0, remaining / 15000 * 100) + '%';
            if (remaining <= 0) { quizTimeout(); return; }
            state.quiz.raf = requestAnimationFrame(tick);
        };
        tick();
    }
    function renderQuiz() {
        if (!state.quiz) return;
        quizHeader.textContent = `Manche ${state.quiz.round} / 5`;
        quizScoreEl.textContent = `Score : ${state.quiz.score}`;
        quizOptions.innerHTML = '';
        state.quiz.options.forEach((opt, i) => {
            const li = document.createElement('li');
            if (i === state.quiz.selected) li.classList.add('selected');
            li.textContent = opt.title || opt.name;
            quizOptions.appendChild(li);
        });
    }
    function quizConfirm() {
        if (!state.quiz) return;
        const opt = state.quiz.options[state.quiz.selected];
        const correct = opt === state.quiz.target;
        if (correct) state.quiz.score++;
        Array.from(quizOptions.children).forEach((li, i) => {
            const o = state.quiz.options[i];
            li.classList.remove('selected');
            if (o === state.quiz.target) li.classList.add('correct');
            else if (i === state.quiz.selected && !correct) li.classList.add('wrong');
        });
        if (state.quiz.raf) cancelAnimationFrame(state.quiz.raf);
        setTimeout(() => quizNextRound(), 1500);
    }
    function quizTimeout() {
        if (!state.quiz) return;
        Array.from(quizOptions.children).forEach((li, i) => {
            const o = state.quiz.options[i];
            li.classList.remove('selected');
            if (o === state.quiz.target) li.classList.add('correct');
        });
        if (state.quiz.raf) cancelAnimationFrame(state.quiz.raf);
        setTimeout(() => quizNextRound(), 1500);
    }
    function endQuiz() {
        if (state.quiz && state.quiz.raf) cancelAnimationFrame(state.quiz.raf);
        state.quiz = null;
        if (!audio.paused) { audio.pause(); state.isPlaying = false; }
        state.view = 'menu';
        playTick(); render();
    }

    /* ====================  BRICK GAME  ==================== */
    function startBrick() {
        state.view = 'game';
        const ctx = gameCanvas.getContext('2d');
        const game = state.game = {
            ctx,
            running: false,
            launched: false,
            score: 0,
            lives: 3,
            paddleX: 0,
            paddleDx: 0,
            ballX: 0, ballY: 0,
            ballVX: 0, ballVY: 0,
            bricks: [],
            raf: null,
            gameOver: false
        };
        gameOverlay.classList.remove('hidden');
        gameOverlayTitle.textContent = 'BRICK';
        gameOverlayText.innerHTML = 'Centre : démarrer / pause<br>Molette : déplacer la raquette<br>MENU : quitter';
        render();
        // Initialize after layout
        requestAnimationFrame(() => brickInit());
    }
    function brickInit() {
        const g = state.game; if (!g) return;
        const dpr = window.devicePixelRatio || 1;
        gameCanvas.width  = gameCanvas.offsetWidth  * dpr;
        gameCanvas.height = gameCanvas.offsetHeight * dpr;
        const W = gameCanvas.width, H = gameCanvas.height;
        g.W = W; g.H = H;
        g.paddleW = W * 0.22;
        g.paddleH = H * 0.025;
        g.paddleX = (W - g.paddleW) / 2;
        g.paddleY = H - H * 0.08;
        g.ballR = Math.min(W, H) * 0.018;
        g.ballX = W / 2; g.ballY = g.paddleY - g.ballR - 2;
        g.ballVX = 0; g.ballVY = 0;
        g.bricks = [];
        const cols = 8, rows = 5;
        const padding = 4 * dpr;
        const top = H * 0.08;
        const left = padding;
        const bw = (W - padding * (cols + 1)) / cols;
        const bh = H * 0.04;
        const colors = ['#e74c3c', '#e67e22', '#f1c40f', '#2ecc71', '#3498db'];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                g.bricks.push({
                    x: left + c * (bw + padding),
                    y: top + r * (bh + padding),
                    w: bw, h: bh,
                    alive: true,
                    color: colors[r]
                });
            }
        }
    }
    function brickLaunch() {
        const g = state.game; if (!g) return;
        if (g.gameOver) { startBrick(); return; }
        if (!g.launched) {
            g.launched = true;
            g.ballVX = (Math.random() > 0.5 ? 1 : -1) * g.W * 0.005;
            g.ballVY = -g.H * 0.008;
            g.running = true;
            gameOverlay.classList.add('hidden');
            brickLoop();
        } else {
            g.running = !g.running;
            if (g.running) { gameOverlay.classList.add('hidden'); brickLoop(); }
            else {
                gameOverlay.classList.remove('hidden');
                gameOverlayTitle.textContent = 'PAUSE';
                gameOverlayText.textContent = 'Centre pour reprendre';
            }
        }
    }
    function brickLoop() {
        const g = state.game; if (!g || !g.running || state.view !== 'game') return;
        const ctx = g.ctx;
        // Move paddle
        if (g.paddleDx) {
            g.paddleX += g.paddleDx;
            g.paddleDx *= 0.6;
            if (Math.abs(g.paddleDx) < 0.5) g.paddleDx = 0;
            g.paddleX = Math.max(0, Math.min(g.W - g.paddleW, g.paddleX));
        }
        // Move ball
        g.ballX += g.ballVX;
        g.ballY += g.ballVY;
        // Wall collisions
        if (g.ballX < g.ballR) { g.ballX = g.ballR; g.ballVX = -g.ballVX; }
        if (g.ballX > g.W - g.ballR) { g.ballX = g.W - g.ballR; g.ballVX = -g.ballVX; }
        if (g.ballY < g.ballR) { g.ballY = g.ballR; g.ballVY = -g.ballVY; }
        // Paddle collision
        if (g.ballY + g.ballR >= g.paddleY &&
            g.ballY - g.ballR <= g.paddleY + g.paddleH &&
            g.ballX >= g.paddleX && g.ballX <= g.paddleX + g.paddleW &&
            g.ballVY > 0) {
            g.ballY = g.paddleY - g.ballR;
            g.ballVY = -Math.abs(g.ballVY);
            const hitOffset = (g.ballX - (g.paddleX + g.paddleW / 2)) / (g.paddleW / 2);
            g.ballVX = hitOffset * g.W * 0.006;
        }
        // Bottom (lose life)
        if (g.ballY > g.H + g.ballR) {
            g.lives--;
            if (g.lives <= 0) { brickGameOver(); return; }
            g.ballX = g.W / 2; g.ballY = g.paddleY - g.ballR - 2;
            g.ballVX = 0; g.ballVY = 0;
            g.launched = false;
            g.running = false;
            gameOverlay.classList.remove('hidden');
            gameOverlayTitle.textContent = 'VIE PERDUE';
            gameOverlayText.textContent = `Vies restantes : ${g.lives} — Centre pour relancer`;
            return;
        }
        // Brick collisions
        let aliveCount = 0;
        for (const b of g.bricks) {
            if (!b.alive) continue;
            aliveCount++;
            if (g.ballX + g.ballR > b.x && g.ballX - g.ballR < b.x + b.w &&
                g.ballY + g.ballR > b.y && g.ballY - g.ballR < b.y + b.h) {
                b.alive = false;
                g.score += 10;
                // Bounce direction by penetration depth
                const overlapX = Math.min(g.ballX + g.ballR - b.x, b.x + b.w - (g.ballX - g.ballR));
                const overlapY = Math.min(g.ballY + g.ballR - b.y, b.y + b.h - (g.ballY - g.ballR));
                if (overlapX < overlapY) g.ballVX = -g.ballVX;
                else                     g.ballVY = -g.ballVY;
                break;
            }
        }
        if (aliveCount === 0) { brickWin(); return; }

        // Render
        ctx.fillStyle = '#0a0a14';
        ctx.fillRect(0, 0, g.W, g.H);
        // Bricks
        for (const b of g.bricks) {
            if (!b.alive) continue;
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w, b.h);
            ctx.strokeStyle = 'rgba(255,255,255,.2)';
            ctx.strokeRect(b.x, b.y, b.w, b.h);
        }
        // Paddle
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(g.paddleX, g.paddleY, g.paddleW, g.paddleH);
        // Ball
        ctx.fillStyle = '#ffd84d';
        ctx.beginPath();
        ctx.arc(g.ballX, g.ballY, g.ballR, 0, Math.PI * 2);
        ctx.fill();
        // HUD
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.font = `bold ${Math.round(g.H * 0.04)}px sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText('Score: ' + g.score, 6, 6);
        ctx.textAlign = 'right';
        ctx.fillText('Vies: ' + g.lives, g.W - 6, 6);
        ctx.textAlign = 'left';

        g.raf = requestAnimationFrame(brickLoop);
    }
    function brickWin() {
        const g = state.game;
        g.running = false; g.gameOver = true;
        gameOverlay.classList.remove('hidden');
        gameOverlayTitle.textContent = 'BRAVO !';
        gameOverlayText.innerHTML = `Score final : ${g.score}<br>Centre pour rejouer · MENU pour quitter`;
    }
    function brickGameOver() {
        const g = state.game;
        g.running = false; g.gameOver = true;
        gameOverlay.classList.remove('hidden');
        gameOverlayTitle.textContent = 'GAME OVER';
        gameOverlayText.innerHTML = `Score : ${g.score}<br>Centre pour rejouer · MENU pour quitter`;
    }
    function endBrick() {
        if (state.game && state.game.raf) cancelAnimationFrame(state.game.raf);
        state.game = null;
        state.view = 'menu';
        playTick(); render();
    }

    /* ====================  STOPWATCH  ==================== */
    function openStopwatch() {
        state.view = 'stopwatch';
        state.stopwatch = { running: false, elapsed: 0, lastTick: 0, laps: [], raf: null };
        renderStopwatch();
        render();
    }
    function closeStopwatch() {
        if (state.stopwatch && state.stopwatch.raf) cancelAnimationFrame(state.stopwatch.raf);
        state.stopwatch = null;
        state.view = 'menu';
        playTick(); render();
    }
    function swToggle() {
        const sw = state.stopwatch; if (!sw) return;
        sw.running = !sw.running;
        if (sw.running) {
            sw.lastTick = performance.now();
            const tick = (now) => {
                if (!state.stopwatch || !state.stopwatch.running) return;
                state.stopwatch.elapsed += now - state.stopwatch.lastTick;
                state.stopwatch.lastTick = now;
                renderStopwatch();
                state.stopwatch.raf = requestAnimationFrame(tick);
            };
            sw.raf = requestAnimationFrame(tick);
        } else {
            if (sw.raf) cancelAnimationFrame(sw.raf);
        }
    }
    function swLap() {
        const sw = state.stopwatch; if (!sw || !sw.running) return;
        sw.laps.push(sw.elapsed);
        renderStopwatch();
    }
    function swReset() {
        if (state.stopwatch && state.stopwatch.raf) cancelAnimationFrame(state.stopwatch.raf);
        state.stopwatch = { running: false, elapsed: 0, lastTick: 0, laps: [], raf: null };
        renderStopwatch();
    }
    function fmtSw(ms) {
        const tot = Math.floor(ms);
        const m = Math.floor(tot / 60000);
        const s = Math.floor((tot % 60000) / 1000);
        const cs = Math.floor((tot % 1000) / 10);
        return `${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}.${cs.toString().padStart(2,'0')}`;
    }
    function renderStopwatch() {
        const sw = state.stopwatch; if (!sw) return;
        swDisplay.textContent = fmtSw(sw.elapsed);
        if (sw.laps.length === 0) { swLaps.innerHTML = ''; return; }
        swLaps.innerHTML = sw.laps.slice().reverse().map((t, i) => {
            const lapNum = sw.laps.length - i;
            const prev = lapNum > 1 ? sw.laps[lapNum - 2] : 0;
            return `<div><span>Tour ${lapNum}</span><span>${fmtSw(t - prev)}</span></div>`;
        }).join('');
    }

    /* ====================  SHAKE  ==================== */
    let lastAcc = null, shakeReadyAt = 0;
    function onMotion(e) {
        const a = e.accelerationIncludingGravity;
        if (!a) return;
        if (lastAcc === null) { lastAcc = { x: a.x || 0, y: a.y || 0, z: a.z || 0 }; return; }
        const dx = (a.x || 0) - lastAcc.x;
        const dy = (a.y || 0) - lastAcc.y;
        const dz = (a.z || 0) - lastAcc.z;
        const speed = Math.sqrt(dx*dx + dy*dy + dz*dz);
        lastAcc = { x: a.x || 0, y: a.y || 0, z: a.z || 0 };
        if (speed > 22 && Date.now() > shakeReadyAt) {
            shakeReadyAt = Date.now() + 1500;
            shuffleSong();
        }
    }
    function enableShakeListener()  { window.addEventListener('devicemotion', onMotion); }
    function disableShakeListener() { window.removeEventListener('devicemotion', onMotion); }
    async function toggleShake() {
        if (settings.shakeEnabled) {
            settings.shakeEnabled = false; disableShakeListener();
            saveSettings(); render(); return;
        }
        if (typeof DeviceMotionEvent !== 'undefined' &&
            typeof DeviceMotionEvent.requestPermission === 'function') {
            try {
                const result = await DeviceMotionEvent.requestPermission();
                if (result !== 'granted') { alert('Permission refusée pour l\'accéléromètre.'); return; }
            } catch (_) { alert('Impossible d\'activer la détection de mouvement.'); return; }
        }
        settings.shakeEnabled = true;
        enableShakeListener();
        saveSettings(); render();
    }

    /* ====================  EASTER EGG: U2  ==================== */
    function aboutTap() {
        const now = Date.now();
        if (now - state.aboutTapAt > 2000) state.aboutTaps = 0;
        state.aboutTapAt = now;
        state.aboutTaps++;
        if (state.aboutTaps >= 7) {
            state.aboutTaps = 0;
            if (settings.u2) setColor(settings.color || 'silver');
            else             setColor('u2');
            updateBackForU2();
            alert(settings.u2 ? 'U2 Edition activée — One love, one life.' : 'U2 Edition désactivée.');
        }
    }
    function updateBackForU2() {
        if (settings.u2) backEngraving.textContent = 'Bono · The Edge\nAdam Clayton · Larry Mullen Jr.';
        else             backEngraving.textContent = settings.engraving || '';
    }

    /* ====================  CLICK WHEEL  ==================== */
    // Hold gate: short-circuits all wheel/center actions when locked
    function holdLocked() { return settings.holdSwitch; }

    wheel.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (holdLocked()) return;
        const dy = e.deltaY;
        if (Math.abs(dy) < 4) return;
        moveSelection(dy > 0 ? 1 : -1);
    }, { passive: false });

    wheel.addEventListener('mousedown', (e) => {
        if (e.target === centerBtn) return;
        if (holdLocked()) return;
        const rect = wheel.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top  + rect.height / 2;
        const dx = e.clientX - cx, dy = e.clientY - cy;
        const r = Math.hypot(dx, dy), R = rect.width / 2;
        if (r < R * 0.34 || r > R * 1.02) return;
        const action = quadrantFromPoint(dx, dy);
        flashWheel(action); handleAction(action);
    });

    let touchState = null;
    const TICK_ANGLE = Math.PI / 12;
    const TAP_THRESHOLD_PX = 12;
    const TAP_THRESHOLD_MS = 350;

    function getPolar(touch, rect) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top  + rect.height / 2;
        const dx = touch.clientX - cx, dy = touch.clientY - cy;
        return { dx, dy, r: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) };
    }
    wheel.addEventListener('touchstart', (e) => {
        if (e.target === centerBtn) return;
        if (e.touches.length !== 1) return;
        if (holdLocked()) return;
        const rect = wheel.getBoundingClientRect();
        const t = e.touches[0];
        const p = getPolar(t, rect);
        const R = rect.width / 2;
        if (p.r < R * 0.32) return;
        e.preventDefault();
        ensureAudioCtx();
        touchState = {
            rect, startX: t.clientX, startY: t.clientY,
            startAngle: p.angle, lastAngle: p.angle,
            accumulated: 0, startTime: Date.now(), moved: false
        };
    }, { passive: false });
    wheel.addEventListener('touchmove', (e) => {
        if (!touchState) return;
        e.preventDefault();
        const t = e.touches[0];
        const dxT = t.clientX - touchState.startX;
        const dyT = t.clientY - touchState.startY;
        if (Math.hypot(dxT, dyT) > TAP_THRESHOLD_PX) touchState.moved = true;
        const p = getPolar(t, touchState.rect);
        let delta = p.angle - touchState.lastAngle;
        if (delta >  Math.PI) delta -= 2 * Math.PI;
        if (delta < -Math.PI) delta += 2 * Math.PI;
        touchState.accumulated += delta;
        touchState.lastAngle = p.angle;
        while (touchState.accumulated >=  TICK_ANGLE) { moveSelection( 1); touchState.accumulated -= TICK_ANGLE; }
        while (touchState.accumulated <= -TICK_ANGLE) { moveSelection(-1); touchState.accumulated += TICK_ANGLE; }
    }, { passive: false });
    wheel.addEventListener('touchend', () => {
        if (!touchState) return;
        const dt = Date.now() - touchState.startTime;
        if (!touchState.moved && dt < TAP_THRESHOLD_MS) {
            const dx = touchState.startX - (touchState.rect.left + touchState.rect.width / 2);
            const dy = touchState.startY - (touchState.rect.top  + touchState.rect.height / 2);
            const action = quadrantFromPoint(dx, dy);
            flashWheel(action); handleAction(action);
        }
        touchState = null;
    });
    wheel.addEventListener('touchcancel', () => { touchState = null; });

    function quadrantFromPoint(dx, dy) {
        const ax = Math.abs(dx), ay = Math.abs(dy);
        if (ay > ax) return dy < 0 ? 'menu' : 'play';
        return dx < 0 ? 'prev' : 'next';
    }
    function flashWheel(action) {
        const cls = 'pressed-' + (action === 'menu' ? 'top' : action === 'play' ? 'bottom' : action === 'prev' ? 'left' : 'right');
        wheel.classList.add(cls);
        setTimeout(() => wheel.classList.remove(cls), 110);
    }
    function handleAction(action) {
        const v = state.view;
        switch (action) {
            case 'menu': back(); break;
            case 'play':
                if (v === 'video')        togglePlayVideo();
                else if (v === 'stopwatch') swToggle();
                else if (v === 'game')      brickLaunch();
                else                        togglePlayAudio();
                break;
            case 'next':
                if (v === 'video')        nextVideo();
                else if (v === 'photo')   moveSelection(1);
                else if (v === 'stopwatch') swLap();
                else if (v === 'now-playing') {
                    // Long-tap on next button could repeat? Keep simple: next song
                    nextSong();
                }
                else                      nextSong();
                break;
            case 'prev':
                if (v === 'video')        prevVideo();
                else if (v === 'photo')   moveSelection(-1);
                else if (v === 'stopwatch') swReset();
                else                      prevSong();
                break;
        }
    }

    /* ====================  CENTER BUTTON (with long-press)  ==================== */
    let centerPressTimer = null;
    let centerLongFired = false;
    let centerCurrentSongId = null;

    function onCenterDown() {
        if (holdLocked()) return;
        ensureAudioCtx();
        centerLongFired = false;
        // Long-press meaning depends on context
        const v = state.view;
        if (v === 'menu') {
            // Capture currently selected song id (for On-The-Go add)
            const items = getCurrentItems();
            const item = items[state.selectedIndex];
            centerCurrentSongId = (item && typeof item.longAction === 'function') ? item : null;
        } else {
            centerCurrentSongId = null;
        }
        centerPressTimer = setTimeout(() => {
            centerLongFired = true;
            // Long-press handlers
            if (state.view === 'now-playing') {
                state.npMode = state.npMode === 'volume' ? 'scrub' : 'volume';
                showNpOverlay(state.npMode === 'volume' ? 'Volume' : 'Défilement',
                    state.npMode === 'volume' ? audio.volume :
                    (audio.duration ? audio.currentTime / audio.duration : 0));
                updateNowPlaying();
                playTick();
            } else if (centerCurrentSongId && centerCurrentSongId.longAction) {
                centerCurrentSongId.longAction();
                playTick();
            }
        }, 600);
    }
    function onCenterUp(e) {
        if (centerPressTimer) { clearTimeout(centerPressTimer); centerPressTimer = null; }
        if (centerLongFired) { centerLongFired = false; return; }
        if (holdLocked()) return;
        if (e) { e.preventDefault(); e.stopPropagation(); }
        const v = state.view;
        if (v === 'video')        togglePlayVideo();
        else if (v === 'now-playing')  togglePlayAudio();
        else if (v === 'viz')          togglePlayAudio();
        else if (v === 'photo')        {/* nothing */}
        else if (v === 'game')         brickLaunch();
        else if (v === 'stopwatch')    swToggle();
        else                           selectCurrent();
    }
    centerBtn.addEventListener('mousedown',  onCenterDown);
    centerBtn.addEventListener('mouseup',    onCenterUp);
    centerBtn.addEventListener('mouseleave', () => {
        if (centerPressTimer) { clearTimeout(centerPressTimer); centerPressTimer = null; }
    });
    centerBtn.addEventListener('touchstart', (e) => { e.preventDefault(); onCenterDown(); }, { passive: false });
    centerBtn.addEventListener('touchend',   (e) => { e.preventDefault(); onCenterUp(e); }, { passive: false });
    centerBtn.addEventListener('touchcancel', () => {
        if (centerPressTimer) { clearTimeout(centerPressTimer); centerPressTimer = null; }
    });

    /* ====================  PAGE-LEVEL SCROLL PREVENTION  ==================== */
    document.addEventListener('touchmove', (e) => {
        if (e.target.closest && e.target.closest('.engraving-overlay')) return;
        if (e.target.closest && e.target.closest('.cover-flow')) return;
        if (e.target.closest && e.target.closest('.menu-list')) return;  // allow scroll inside list
        if (e.target.closest && e.target.closest('.sw-laps')) return;
        if (e.target && e.target.closest && e.target.closest('.ipod')) e.preventDefault();
    }, { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());

    /* ====================  KEYBOARD  ==================== */
    window.addEventListener('keydown', (e) => {
        if (engravingOverlay.classList.contains('active')) return;
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        if (holdLocked() && e.key !== 'h' && e.key !== 'H') return;
        const v = state.view;
        switch (e.key) {
            case 'ArrowDown': moveSelection( 1); e.preventDefault(); break;
            case 'ArrowUp':   moveSelection(-1); e.preventDefault(); break;
            case 'Enter':
                if (v === 'menu' || v === 'coverflow' || v === 'quiz') selectCurrent();
                else if (v === 'video') togglePlayVideo();
                else if (v === 'game')  brickLaunch();
                else if (v === 'stopwatch') swToggle();
                else togglePlayAudio();
                e.preventDefault(); break;
            case 'Escape':
            case 'Backspace': back(); e.preventDefault(); break;
            case ' ':
                if (v === 'video') togglePlayVideo();
                else if (v === 'game') brickLaunch();
                else if (v === 'stopwatch') swToggle();
                else togglePlayAudio();
                e.preventDefault(); break;
            case 'ArrowRight':
                if (v === 'video') nextVideo();
                else if (v === 'photo') moveSelection(1);
                else if (v === 'stopwatch') swLap();
                else nextSong();
                e.preventDefault(); break;
            case 'ArrowLeft':
                if (v === 'video') prevVideo();
                else if (v === 'photo') moveSelection(-1);
                else if (v === 'stopwatch') swReset();
                else prevSong();
                e.preventDefault(); break;
            case 'r': case 'R': cycleRepeat(); break;
            case 's': case 'S': toggleShuffle(); break;
            case 'h': case 'H': toggleHold(); break;
        }
    });

    /* ====================  INIT  ==================== */
    function applySettings() {
        setColor(settings.u2 ? 'u2' : settings.color);
        screenEl.classList.toggle('night', settings.nightMode);
        backEngraving.textContent = settings.engraving || '';
        document.documentElement.style.setProperty('--screen-brightness', (settings.brightness / 100).toString());
        if (settings.shakeEnabled) enableShakeListener();
        audio.volume = settings.volume;
    }
    async function init() {
        applySettings();
        if (settings.u2) updateBackForU2();

        try {
            const songs  = await idbGetAll('songs');
            const videos = await idbGetAll('videos');
            const photos = await idbGetAll('photos');
            songs.forEach(rec => {
                const url = URL.createObjectURL(rec.blob);
                const art = rec.art ? URL.createObjectURL(rec.art) : null;
                state.songs.push({
                    id: rec.id, file: rec.blob, url, name: rec.name,
                    title: rec.title || rec.name, artist: rec.artist || '', album: rec.album || '',
                    art, artBlob: rec.art || null
                });
            });
            videos.forEach(rec => {
                const url = URL.createObjectURL(rec.blob);
                const thumb = rec.thumb ? URL.createObjectURL(rec.thumb) : null;
                state.videos.push({
                    id: rec.id, file: rec.blob, url, name: rec.name,
                    thumb, thumbBlob: rec.thumb || null, duration: 0
                });
            });
            photos.forEach(rec => {
                const url = URL.createObjectURL(rec.blob);
                const thumb = rec.thumb ? URL.createObjectURL(rec.thumb) : null;
                state.photos.push({
                    id: rec.id, file: rec.blob, url, name: rec.name,
                    thumb, thumbBlob: rec.thumb || null
                });
            });
        } catch (_) {}

        rebuildCoverFlowItems();
        handleOrientation();
        render();
    }
    init();
})();
