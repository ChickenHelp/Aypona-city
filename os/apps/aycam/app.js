/* =============================================================
   AyCam · Aypona OS  ·  app.js
   Native PWA Camera — Vanilla JS, no build step.
   ============================================================= */

(() => {
  'use strict';

  // ---------- Filter definitions ----------
  const FILTERS = [
    { id:'none',    name:'Original', css:'none',                                                                  thumb:'thumb-none'    },
    { id:'eclat',   name:'Éclat',    css:'brightness(1.08) saturate(1.15) contrast(.96) blur(.3px)',              thumb:'thumb-eclat'   },
    { id:'vintage', name:'Vintage',  css:'sepia(.45) contrast(1.12) brightness(1.05) saturate(1.35) hue-rotate(-8deg)', thumb:'thumb-vintage' },
    { id:'noir',    name:'Noir',     css:'grayscale(1) contrast(1.22) brightness(1.02)',                          thumb:'thumb-noir'    },
    { id:'sepia',   name:'Sépia',    css:'sepia(1) contrast(1.05) brightness(1.04)',                              thumb:'thumb-sepia'   },
    { id:'cyber',   name:'Cyberpunk',css:'hue-rotate(280deg) saturate(2.2) contrast(1.18) brightness(.96)',       thumb:'thumb-cyber'   },
    { id:'arctic',  name:'Arctic',   css:'hue-rotate(180deg) saturate(.8) brightness(1.1) contrast(1.08)',        thumb:'thumb-arctic'  },
  ];

  // ---------- DOM refs ----------
  const $ = (s) => document.querySelector(s);
  const video        = $('#video');
  const canvas       = $('#capture-canvas');
  const app          = $('#app');
  const grid         = $('#grid');
  const levelBar     = document.querySelector('.level-bar');
  const flash        = $('#flash');
  const permission   = $('#permission');
  const permBtn      = $('#perm-btn');
  const permMsg      = $('#perm-msg');
  const btnGrid      = $('#btn-grid');
  const btnFlash     = $('#btn-flash');
  const btnFlip      = $('#btn-flip');
  const shutter      = $('#shutter');
  const burstCounter = $('#burst-counter');
  const thumbBtn     = $('#thumb');
  const filtersTrack = $('#filters-track');
  const zoomInput    = $('#zoom');
  const zoomVal      = $('#zoom-value');
  const expoInput    = $('#exposure');
  const expoVal      = $('#exposure-value');
  const toast        = $('#toast');
  const gallery      = $('#gallery');
  const galGrid      = $('#gal-grid');
  const galClose     = $('#gal-close');
  const galClear     = $('#gal-clear');
  const viewer       = $('#viewer');
  const viewerImg    = $('#viewer-img');
  const viewerClose  = $('#viewer-close');
  const viewerDl     = $('#viewer-download');

  // ---------- State ----------
  const state = {
    stream: null,
    track: null,
    facingMode: 'environment',
    filterIdx: 0,
    flashOn: false,
    gridOn: false,
    capturing: false,
    burstTimer: null,
    burstHoldTimer: null,
    burstCount: 0,
    photos: [],
    nativeZoomMin: null,
    nativeZoomMax: null,
    nativeZoomStep: null,
    cssZoom: 1,
    exposure: 0,
    levelDeg: 0,
    viewerIdx: -1,
  };

  // ---------- Utils ----------
  function showToast(msg, ms = 1600){
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove('show'), ms);
  }

  function tsName(ext = 'jpg'){
    const d = new Date();
    const pad = (n, l=2) => String(n).padStart(l,'0');
    return `AyCam_${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}_${pad(d.getMilliseconds(),3)}.${ext}`;
  }

  // ---------- Filter strip ----------
  function buildFilters(){
    filtersTrack.innerHTML = FILTERS.map((f,i)=>`
      <button class="filter-chip ${i===state.filterIdx?'active':''}" data-i="${i}" aria-label="Filtre ${f.name}">
        <span class="filter-thumb ${f.thumb}"></span>
        <span class="filter-name">${f.name}</span>
      </button>
    `).join('');
    filtersTrack.querySelectorAll('.filter-chip').forEach(el => {
      el.addEventListener('click', () => setFilter(parseInt(el.dataset.i,10)));
    });
  }
  function setFilter(i){
    state.filterIdx = i;
    filtersTrack.querySelectorAll('.filter-chip').forEach(el => {
      el.classList.toggle('active', parseInt(el.dataset.i,10) === i);
    });
    applyExposure(state.exposure);
    const active = filtersTrack.querySelector('.filter-chip.active');
    if (active) active.scrollIntoView({behavior:'smooth', inline:'center', block:'nearest'});
  }

  // ---------- Camera ----------
  async function startCamera(facingMode = state.facingMode){
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
      showPermission({ name:'NotSupported' });
      return;
    }
    const constraints = {
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width:  { ideal: 1920 },
        height: { ideal: 1080 },
      }
    };
    // Safety: if getUserMedia hangs (e.g. iframe permission denied silently), show permission UI after 4s
    const safetyTimer = setTimeout(() => {
      if (!state.stream){
        console.warn('[AyCam] Camera startup timeout — showing permission overlay');
        showPermission({ name: 'Timeout' });
      }
    }, 4000);
    try{
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      clearTimeout(safetyTimer);
      state.stream = stream;
      state.track  = stream.getVideoTracks()[0];
      state.facingMode = facingMode;
      video.srcObject = stream;
      video.classList.toggle('front', facingMode === 'user');

      const caps = state.track.getCapabilities ? state.track.getCapabilities() : {};
      if (caps.zoom){
        state.nativeZoomMin  = caps.zoom.min ?? 1;
        state.nativeZoomMax  = caps.zoom.max ?? 5;
        state.nativeZoomStep = caps.zoom.step ?? 0.01;
        zoomInput.min  = state.nativeZoomMin;
        zoomInput.max  = state.nativeZoomMax;
        zoomInput.step = state.nativeZoomStep;
        zoomInput.value= state.nativeZoomMin;
      } else {
        state.nativeZoomMin = null;
        zoomInput.min = 1; zoomInput.max = 5; zoomInput.step = 0.01;
        zoomInput.value = 1;
      }
      updateZoomDisplay();
      applyZoom(parseFloat(zoomInput.value));
      applyExposure(parseFloat(expoInput.value));
      hidePermission();
    } catch(err){
      clearTimeout(safetyTimer);
      console.warn('Camera error:', err);
      showPermission(err);
    }
  }

  function stopCamera(){
    if (state.stream){
      state.stream.getTracks().forEach(t => t.stop());
    }
    state.stream = null;
    state.track  = null;
  }

  function showPermission(err){
    let msg = "AyCam a besoin d'accéder à votre caméra. Aucune image ne quitte votre appareil.";
    if (err){
      if (err.name === 'NotAllowedError' || err.name === 'SecurityError'){
        msg = "Accès refusé. Activez la caméra dans les réglages du navigateur, puis réessayez.";
      } else if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError'){
        msg = "Aucune caméra n'a été détectée sur cet appareil.";
      } else if (err.name === 'NotReadableError'){
        msg = "La caméra est utilisée par une autre application. Fermez-la et réessayez.";
      } else if (err.name === 'NotSupported'){
        msg = "Ce navigateur ne supporte pas l'API caméra. Essayez Safari ou Chrome récent en HTTPS.";
      } else if (err.name === 'Timeout'){
        msg = "La caméra ne répond pas. Si vous êtes dans Aypona OS, vérifiez que l'iframe a bien l'attribut allow=\"camera\".";
      }
    }
    permMsg.textContent = msg;
    permission.classList.remove('hidden');
  }
  function hidePermission(){ permission.classList.add('hidden'); }

  async function flipCamera(){
    btnFlip.style.transition = 'transform 400ms var(--ease)';
    btnFlip.style.transform = 'rotate(180deg)';
    setTimeout(() => { btnFlip.style.transform = ''; }, 420);
    await startCamera(state.facingMode === 'environment' ? 'user' : 'environment');
  }

  // ---------- Zoom ----------
  function updateZoomDisplay(){
    const v = parseFloat(zoomInput.value);
    zoomVal.textContent = `${v.toFixed(1)}×`;
  }
  function applyZoom(v){
    if (state.nativeZoomMin !== null && state.track && state.track.applyConstraints){
      try {
        state.track.applyConstraints({ advanced: [{ zoom: v }] });
        video.style.removeProperty('--css-zoom');
        video.classList.remove('zoomed');
      } catch(e){
        state.cssZoom = v;
        video.style.setProperty('--css-zoom', v);
        video.classList.toggle('zoomed', v > 1.001);
      }
    } else {
      state.cssZoom = v;
      video.style.setProperty('--css-zoom', v);
      video.classList.toggle('zoomed', v > 1.001);
    }
  }

  // ---------- Exposure ----------
  function applyExposure(v){
    state.exposure = v;
    expoVal.textContent = (v >= 0 ? '+' : '') + v.toFixed(1);

    if (state.track && state.track.getCapabilities){
      const caps = state.track.getCapabilities();
      if (caps && caps.exposureCompensation){
        try {
          const min = caps.exposureCompensation.min;
          const max = caps.exposureCompensation.max;
          const mapped = v < 0 ? min * Math.abs(v) : max * v;
          state.track.applyConstraints({ advanced: [{ exposureCompensation: mapped }] });
        } catch(e){}
      }
    }
    const fBase = FILTERS[state.filterIdx].css;
    const expoCSS = `brightness(${(1 + v*0.35).toFixed(3)}) contrast(${(1 + v*0.08).toFixed(3)})`;
    video.style.filter = fBase === 'none' ? expoCSS : `${fBase} ${expoCSS}`;
  }

  // ---------- Capture ----------
  async function capture({burst=false} = {}){
    if (!state.stream || !video.videoWidth) return;
    if (state.capturing && !burst) return;
    state.capturing = true;

    flash.classList.remove('fire');
    void flash.offsetWidth;
    flash.classList.add('fire');

    const w = video.videoWidth;
    const h = video.videoHeight;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const fBase = FILTERS[state.filterIdx].css;
    const expo  = state.exposure;
    const expoCSS = `brightness(${(1 + expo*0.35).toFixed(3)}) contrast(${(1 + expo*0.08).toFixed(3)})`;
    const composed = fBase === 'none' ? expoCSS : `${fBase} ${expoCSS}`;
    ctx.filter = composed;

    if (state.facingMode === 'user'){
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }

    if (state.nativeZoomMin === null && state.cssZoom > 1.001){
      const z = state.cssZoom;
      const cw = w / z, ch = h / z;
      const cx = (w - cw) / 2, cy = (h - ch) / 2;
      ctx.drawImage(video, cx, cy, cw, ch, 0, 0, w, h);
    } else {
      ctx.drawImage(video, 0, 0, w, h);
    }

    ctx.setTransform(1,0,0,1,0,0);
    ctx.filter = 'none';

    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.94));
    if (!blob){ state.capturing = false; return; }

    const url = URL.createObjectURL(blob);
    const name = tsName('jpg');
    const photo = { url, blob, name };
    state.photos.unshift(photo);
    updateThumb(photo);

    if (!burst){
      triggerDownload(blob, name);
    }

    state.capturing = false;
    if (navigator.vibrate) navigator.vibrate(burst ? 8 : 16);
  }

  function triggerDownload(blob, name){
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 100);
  }

  function updateThumb(photo){
    thumbBtn.innerHTML = '';
    const img = document.createElement('img');
    img.src = photo.url;
    img.alt = '';
    thumbBtn.appendChild(img);
    thumbBtn.classList.add('has-photo','bump');
    setTimeout(()=>thumbBtn.classList.remove('bump'), 600);
  }

  // ---------- Burst ----------
  function startBurst(){
    state.burstCount = 0;
    burstCounter.textContent = '0';
    burstCounter.classList.add('show');
    shutter.classList.add('bursting');
    state.burstTimer = setInterval(async () => {
      await capture({burst:true});
      state.burstCount += 1;
      burstCounter.textContent = state.burstCount;
    }, 280);
  }
  function stopBurst(){
    clearInterval(state.burstTimer);
    state.burstTimer = null;
    shutter.classList.remove('bursting');
    if (state.burstCount > 0){
      const total = state.burstCount;
      showToast(`${total} photo${total>1?'s':''} en rafale enregistrée${total>1?'s':''}`);
      for (let i = 0; i < total; i++){
        const p = state.photos[i];
        if (p) setTimeout(() => triggerDownload(p.blob, p.name), i * 90);
      }
    }
    setTimeout(()=>{
      burstCounter.classList.remove('show');
      burstCounter.textContent = '0';
    }, 600);
  }

  // ---------- Shutter pointer logic ----------
  const HOLD_MS = 360;

  shutter.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.burstHoldTimer = setTimeout(() => {
      state.burstHoldTimer = null;
      startBurst();
    }, HOLD_MS);
  });

  function endShutterPress(){
    if (state.burstHoldTimer){
      clearTimeout(state.burstHoldTimer);
      state.burstHoldTimer = null;
      capture();
    } else if (state.burstTimer){
      stopBurst();
    }
  }
  shutter.addEventListener('pointerup', endShutterPress);
  shutter.addEventListener('pointercancel', endShutterPress);
  shutter.addEventListener('pointerleave', () => {
    if (state.burstHoldTimer){
      clearTimeout(state.burstHoldTimer);
      state.burstHoldTimer = null;
    } else if (state.burstTimer){
      stopBurst();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.repeat && gallery.classList.contains('hidden') && viewer.classList.contains('hidden')){
      e.preventDefault();
      capture();
    } else if (e.key === 'Escape'){
      if (!viewer.classList.contains('hidden')) closeViewer();
      else if (!gallery.classList.contains('hidden')) closeGallery();
    }
  });

  // ---------- Toggles ----------
  btnGrid.addEventListener('click', () => {
    state.gridOn = !state.gridOn;
    grid.classList.toggle('hidden', !state.gridOn);
    btnGrid.setAttribute('aria-pressed', String(state.gridOn));
    showToast(state.gridOn ? 'Grille activée · niveau actif' : 'Grille désactivée');
    if (state.gridOn) ensureOrientation();
  });

  btnFlash.addEventListener('click', () => {
    state.flashOn = !state.flashOn;
    btnFlash.setAttribute('aria-pressed', String(state.flashOn));
    showToast(state.flashOn ? 'Flash écran activé' : 'Flash écran désactivé');
  });

  btnFlip.addEventListener('click', flipCamera);
  permBtn.addEventListener('click', () => startCamera(state.facingMode));

  zoomInput.addEventListener('input', () => {
    updateZoomDisplay();
    applyZoom(parseFloat(zoomInput.value));
  });
  expoInput.addEventListener('input', () => {
    applyExposure(parseFloat(expoInput.value));
  });

  // ---------- Gyroscope leveler ----------
  let orientationStarted = false;
  function handleOrientation(e){
    const gamma = e.gamma || 0;
    const deg = Math.max(-25, Math.min(25, gamma));
    state.levelDeg = deg;
    levelBar.style.setProperty('--tilt', `${deg}deg`);
    levelBar.classList.toggle('aligned', Math.abs(gamma) < 1.2);
  }
  async function ensureOrientation(){
    if (orientationStarted) return;
    if (typeof DeviceOrientationEvent === 'undefined') return;
    try{
      if (typeof DeviceOrientationEvent.requestPermission === 'function'){
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') return;
      }
      window.addEventListener('deviceorientation', handleOrientation, true);
      orientationStarted = true;
    } catch(e){}
  }

  // ---------- Tap to focus ----------
  video.addEventListener('click', (e) => {
    const rect = video.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    spawnFocusRing(x, y);
    if (state.track && state.track.getCapabilities){
      const caps = state.track.getCapabilities();
      if (caps && caps.pointsOfInterest){
        try {
          state.track.applyConstraints({
            advanced: [{ pointsOfInterest: [{ x: x/rect.width, y: y/rect.height }] }]
          });
        } catch(e){}
      }
    }
  });

  function spawnFocusRing(x, y){
    if (!document.querySelector('#focus-style')){
      const s = document.createElement('style');
      s.id = 'focus-style';
      s.textContent = `@keyframes focusRing{0%{transform:scale(1.6);opacity:0}40%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:0}}`;
      document.head.appendChild(s);
    }
    const ring = document.createElement('div');
    ring.style.cssText = `
      position:absolute;left:${x-32}px;top:${y-32}px;width:64px;height:64px;
      border-radius:50%;border:1.5px solid #fff;pointer-events:none;z-index:5;
      box-shadow:0 0 24px rgba(255,255,255,.4);
      animation:focusRing 700ms cubic-bezier(.22,.61,.36,1) forwards;
    `;
    app.appendChild(ring);
    setTimeout(()=>ring.remove(), 750);
  }

  // ---------- Pinch to zoom ----------
  let pinchStartDist = 0, pinchStartZoom = 1;
  video.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2){
      pinchStartDist = touchDist(e.touches);
      pinchStartZoom = parseFloat(zoomInput.value);
    }
  }, {passive:true});
  video.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2){
      const d = touchDist(e.touches);
      const ratio = d / pinchStartDist;
      const min = parseFloat(zoomInput.min);
      const max = parseFloat(zoomInput.max);
      let nz = pinchStartZoom * ratio;
      nz = Math.max(min, Math.min(max, nz));
      zoomInput.value = nz;
      updateZoomDisplay();
      applyZoom(nz);
    }
  }, {passive:true});
  function touchDist(t){
    const dx = t[0].clientX - t[1].clientX;
    const dy = t[0].clientY - t[1].clientY;
    return Math.hypot(dx, dy);
  }

  // ---------- Gallery ----------
  function openGallery(){
    galGrid.innerHTML = state.photos.map((p,i) => `<img src="${p.url}" data-i="${i}" alt="">`).join('');
    gallery.classList.toggle('empty', state.photos.length === 0);
    gallery.classList.remove('hidden');
    galGrid.querySelectorAll('img').forEach(img => {
      img.addEventListener('click', () => openViewer(parseInt(img.dataset.i,10)));
    });
  }
  function closeGallery(){ gallery.classList.add('hidden'); }
  function clearGallery(){
    state.photos.forEach(p => URL.revokeObjectURL(p.url));
    state.photos = [];
    thumbBtn.innerHTML = `
      <span class="thumb-empty">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2.5"/>
          <circle cx="9" cy="9" r="1.6"/>
          <path d="M21 15l-5-5L5 21"/>
        </svg>
      </span>`;
    thumbBtn.classList.remove('has-photo');
    openGallery();
    showToast('Galerie de session vidée');
  }

  thumbBtn.addEventListener('click', openGallery);
  galClose.addEventListener('click', closeGallery);
  galClear.addEventListener('click', () => {
    if (state.photos.length === 0) return;
    clearGallery();
  });

  // ---------- Viewer ----------
  function openViewer(idx){
    if (idx < 0 || idx >= state.photos.length) return;
    state.viewerIdx = idx;
    viewerImg.src = state.photos[idx].url;
    viewer.classList.remove('hidden');
  }
  function closeViewer(){ viewer.classList.add('hidden'); state.viewerIdx = -1; }

  viewerClose.addEventListener('click', closeViewer);
  viewerDl.addEventListener('click', () => {
    const p = state.photos[state.viewerIdx];
    if (p) triggerDownload(p.blob, p.name);
  });
  viewer.addEventListener('click', (e) => {
    if (e.target === viewer || e.target === viewerImg) closeViewer();
  });

  // ---------- Init ----------
  function init(){
    buildFilters();
    setFilter(0);
    // a11y: announce app is now interactive (visibility is handled by CSS z-index, not opacity)
    setTimeout(() => { app.setAttribute('aria-hidden','false'); }, 600);
    startCamera('environment');
    window.addEventListener('beforeunload', stopCamera);
  }
  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
