/* ===== AyWardrobe — app.js ===== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const STORE = 'aywardrobe.v1';
const AI_ENDPOINT = '/.netlify/functions/aywardrobe-ai';

const CAT_EMOJI = { haut:'👕', bas:'👖', robe:'👗', veste:'🧥', chaussures:'👟', accessoire:'🧢' };
const CAT_LABEL = { haut:'Haut', bas:'Bas', robe:'Robe', veste:'Veste', chaussures:'Chaussures', accessoire:'Accessoire' };
const COLORS = [
  { name:'Noir', hex:'#1c1c1f' }, { name:'Blanc', hex:'#f3f0ea' }, { name:'Gris', hex:'#8a8a90' },
  { name:'Écru', hex:'#d8c9ad' }, { name:'Marine', hex:'#1f3354' }, { name:'Bleu', hex:'#3b6ea5' },
  { name:'Vert', hex:'#3d6b4f' }, { name:'Rouge', hex:'#a83a3a' }, { name:'Bordeaux', hex:'#5e2230' },
  { name:'Camel', hex:'#b07c4a' }, { name:'Rose', hex:'#cf8aa0' }, { name:'Violet', hex:'#6b4f8a' },
];

/* ---------- state ---------- */
let state = { items:[], saved:[], weather:null, occ:'Décontracté' };
let filter = 'all';
let draft = { cat:'haut', color:COLORS[0], season:'Toutes' };

function load(){
  try{ const r = JSON.parse(localStorage.getItem(STORE)); if(r){ state = { ...state, ...r }; } }catch{}
}
function save(){ localStorage.setItem(STORE, JSON.stringify(state)); }

/* ---------- toast ---------- */
let toastT;
function toast(msg){
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(()=> t.hidden = true, 2400);
}

/* ---------- navigation ---------- */
function go(view){
  $$('.view').forEach(v => v.hidden = v.dataset.view !== view);
  $$('.tab').forEach(t => t.classList.toggle('is-active', t.dataset.go === view));
  $('.composer').style.display = view === 'advice' ? 'flex' : 'none';
  if(view === 'lookbook') renderLookbook();
  window.scrollTo({ top:0, behavior:'smooth' });
}
$$('.tab').forEach(t => t.addEventListener('click', () => go(t.dataset.go)));
$$('[data-go-btn]').forEach(b => b.addEventListener('click', () => go(b.dataset.goBtn)));

/* ---------- closet render ---------- */
function renderCloset(){
  const grid = $('#closetGrid'), empty = $('#closetEmpty');
  let items;
  if(filter === 'all') items = state.items;
  else if(filter === 'fav') items = state.items.filter(i => i.fav);
  else items = state.items.filter(i => i.cat === filter);
  $('#closetCount').textContent = `${state.items.length} pièce${state.items.length>1?'s':''}`;

  if(!state.items.length){ grid.innerHTML=''; empty.hidden=false; return; }
  empty.hidden = true;

  if(!items.length){
    const msg = filter === 'fav' ? 'Aucun favori. Touche le ♥ d’une pièce.' : 'Aucune pièce dans cette catégorie.';
    grid.innerHTML = `<p class="muted" style="grid-column:1/-1;padding:24px 4px">${msg}</p>`;
    return;
  }

  grid.innerHTML = items.map((i,idx)=>`
    <article class="card" style="--swatch:${i.color.hex}33;animation-delay:${idx*30}ms">
      <button class="card-fav ${i.fav?'on':''}" data-fav="${i.id}" aria-label="Favori">${i.fav?'★':'☆'}</button>
      <button class="card-del" data-del="${i.id}" aria-label="Supprimer">✕</button>
      <div class="card-art">${CAT_EMOJI[i.cat]}</div>
      <div class="card-body">
        <div class="card-name">${esc(i.nom)}</div>
        <div class="card-meta">
          <span class="dot" style="background:${i.color.hex}"></span>
          <span>${i.color.name} · ${i.season}</span>
        </div>
      </div>
    </article>`).join('');

  $$('[data-del]', grid).forEach(b => b.addEventListener('click', () => removeItem(b.dataset.del)));
  $$('[data-fav]', grid).forEach(b => b.addEventListener('click', () => toggleFav(b.dataset.fav)));
}
function toggleFav(id){
  const it = state.items.find(i => i.id === id);
  if(!it) return;
  it.fav = !it.fav; save(); renderCloset();
}
const esc = s => (s||'').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function removeItem(id){
  state.items = state.items.filter(i => i.id !== id);
  save(); renderCloset(); toast('Pièce supprimée');
}

/* ---------- filters ---------- */
$$('.filter').forEach(f => f.addEventListener('click', () => {
  filter = f.dataset.cat;
  $$('.filter').forEach(x => x.classList.toggle('is-active', x === f));
  renderCloset();
}));

/* ---------- add modal ---------- */
function buildSwatches(){
  $('#f-color').innerHTML = COLORS.map((c,i)=>
    `<button class="swatch ${i===0?'is-active':''}" data-c="${i}" style="background:${c.hex}" title="${c.name}" type="button"></button>`
  ).join('');
  $$('#f-color .swatch').forEach(s => s.addEventListener('click', ()=>{
    $$('#f-color .swatch').forEach(x=>x.classList.remove('is-active'));
    s.classList.add('is-active'); draft.color = COLORS[+s.dataset.c];
  }));
}
function openModal(){
  draft = { cat:'haut', color:COLORS[0], season:'Toutes' };
  $('#f-nom').value = '';
  $$('#f-cat button').forEach((b,i)=>b.classList.toggle('is-active', i===0));
  $$('#f-season button').forEach((b,i)=>b.classList.toggle('is-active', i===0));
  buildSwatches();
  $('#modal').hidden = false;
  setTimeout(()=> $('#f-nom').focus(), 250);
}
function closeModal(){ $('#modal').hidden = true; }

$('#addBtn').addEventListener('click', openModal);
$('#modalClose').addEventListener('click', closeModal);
$('#modalCancel').addEventListener('click', closeModal);
$('#modal').addEventListener('click', e => { if(e.target.id==='modal') closeModal(); });
$$('[data-action="add"]').forEach(b=>b.addEventListener('click', openModal));

$$('#f-cat button').forEach(b => b.addEventListener('click', ()=>{
  $$('#f-cat button').forEach(x=>x.classList.remove('is-active'));
  b.classList.add('is-active'); draft.cat = b.dataset.v;
}));
$$('#f-season button').forEach(b => b.addEventListener('click', ()=>{
  $$('#f-season button').forEach(x=>x.classList.remove('is-active'));
  b.classList.add('is-active'); draft.season = b.dataset.v;
}));

$('#modalSave').addEventListener('click', ()=>{
  const nom = $('#f-nom').value.trim();
  if(!nom){ toast('Donne un nom à ta pièce'); $('#f-nom').focus(); return; }
  state.items.unshift({ id:Date.now().toString(36), nom, cat:draft.cat, color:draft.color, season:draft.season });
  save(); renderCloset(); closeModal(); toast('Pièce ajoutée ✦');
});

/* ---------- weather ---------- */
function syncWeather(){
  $('#weatherIcon').textContent = state.weather ? state.weather.icon : '☁️';
  $('#weatherLabel').textContent = state.weather ? state.weather.label : 'Météo';
}
$('#weatherChip').addEventListener('click', ()=> $('#weatherModal').hidden = false);
$('#weatherClose').addEventListener('click', ()=> $('#weatherModal').hidden = true);
$('#weatherModal').addEventListener('click', e=>{ if(e.target.id==='weatherModal') $('#weatherModal').hidden = true; });

$$('#weatherOpts button:not(#weatherAuto)').forEach(b => b.addEventListener('click', ()=>{
  state.weather = { label:b.dataset.w, icon:b.dataset.i };
  save(); syncWeather(); $('#weatherModal').hidden = true; toast(`Météo : ${b.dataset.w}`);
}));

$('#weatherAuto').addEventListener('click', detectWeather);

// WMO weather code → catégorie maison
function mapWeather(code, temp){
  let label = 'Nuageux', icon = '☁️';
  if(code === 0){ label='Ensoleillé'; icon='☀️'; }
  else if([1,2,3,45,48].includes(code)){ label='Nuageux'; icon='☁️'; }
  else if([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99].includes(code)){ label='Pluvieux'; icon='🌧️'; }
  else if([71,73,75,77,85,86].includes(code)){ label='Froid'; icon='❄️'; }
  if(temp <= 5){ label='Froid'; icon='❄️'; }
  else if(temp >= 28){ label='Chaud'; icon='🔥'; }
  return { label, icon };
}

function detectWeather(){
  const btn = $('#weatherAuto');
  if(!navigator.geolocation){ toast('Géolocalisation indisponible'); return; }
  btn.disabled = true; btn.textContent = '📍 Localisation…';

  navigator.geolocation.getCurrentPosition(async pos => {
    try{
      const { latitude:lat, longitude:lon } = pos.coords;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,weather_code`;
      const r = await fetch(url);
      if(!r.ok) throw new Error('meteo');
      const d = await r.json();
      const temp = Math.round(d.current.temperature_2m);
      const w = mapWeather(d.current.weather_code, temp);
      state.weather = { label:`${w.label} ${temp}°`, icon:w.icon, base:w.label, temp };
      save(); syncWeather();
      $('#weatherModal').hidden = true;
      toast(`Météo : ${w.label}, ${temp}°`);
    }catch{
      toast('Météo indisponible, choisis à la main');
    }finally{
      btn.disabled = false; btn.textContent = '📍 Détecter ma position';
    }
  }, () => {
    btn.disabled = false; btn.textContent = '📍 Détecter ma position';
    toast('Position refusée — choisis à la main');
  }, { timeout:9000, maximumAge:600000 });
}

/* ---------- occasions ---------- */
$$('.occ').forEach(o => o.addEventListener('click', ()=>{
  $$('.occ').forEach(x=>x.classList.remove('is-active'));
  o.classList.add('is-active'); state.occ = o.dataset.occ;
}));

/* ---------- outfit generation ---------- */
$('#generateBtn').addEventListener('click', generateOutfit);

async function generateOutfit(){
  if(state.items.length < 2){
    toast('Ajoute au moins 2 pièces d’abord');
    go('closet'); return;
  }
  const box = $('#outfitResult');
  box.hidden = false;
  box.innerHTML = `<div class="outfit-card"><div class="bubble typing" style="margin:0"><i></i><i></i><i></i></div><p class="muted" style="margin-top:12px">Le styliste compose ta tenue…</p></div>`;
  $('#generateBtn').disabled = true;

  const payload = {
    mode:'outfit',
    occasion: state.occ,
    weather: state.weather ? (state.weather.base || state.weather.label) : 'non précisée',
    wardrobe: state.items.map(i => ({ id:i.id, nom:i.nom, cat:i.cat, couleur:i.color.name, saison:i.season, favori: !!i.fav })),
  };

  try{
    const data = await callAI(payload);
    renderOutfit(data);
  }catch(err){
    box.innerHTML = `<div class="outfit-card"><p class="muted">Le styliste est injoignable pour l’instant. Vérifie que la fonction Netlify et la clé <code>GROQ_API_KEY</code> sont bien configurées.</p></div>`;
  }finally{
    $('#generateBtn').disabled = false;
  }
}

function renderOutfit(data){
  const byId = Object.fromEntries(state.items.map(i => [i.id, i]));
  const picked = (data.pieces||[]).map(p => byId[p.id] || state.items.find(i => i.nom === p.nom)).filter(Boolean);
  const seen = new Set(); const uniq = picked.filter(i => !seen.has(i.id) && seen.add(i.id));

  lastOutfit = {
    titre: data.titre || 'Ta tenue',
    vibe: data.vibe || state.occ,
    occ: state.occ,
    weather: state.weather ? (state.weather.base || state.weather.label) : null,
    conseil: data.conseil || '',
    pieceIds: uniq.map(i => i.id),
  };

  const rows = uniq.map(i => `
    <div class="piece-row">
      <div class="piece-emoji" style="--swatch:${i.color.hex}40">${CAT_EMOJI[i.cat]}</div>
      <div class="piece-info"><b>${esc(i.nom)}</b><span>${CAT_LABEL[i.cat]} · ${i.color.name}</span></div>
    </div>`).join('');

  $('#outfitResult').innerHTML = `
    <div class="outfit-card">
      <div class="outfit-title">${esc(data.titre || 'Ta tenue')}</div>
      <div class="outfit-vibe">${esc(data.vibe || state.occ)}</div>
      <div class="outfit-pieces">${rows || '<p class="muted">Aucune pièce sélectionnée.</p>'}</div>
      ${data.conseil ? `<div class="outfit-note">${esc(data.conseil)}</div>` : ''}
      ${data.manque ? `<p class="outfit-missing">💡 Pour aller plus loin : ${esc(data.manque)}</p>` : ''}
      <button class="outfit-save" type="button" id="saveLook">♡ Sauvegarder dans le Lookbook</button>
      <button class="btn-ghost" style="width:100%;margin-top:10px" type="button" id="regen">Proposer une autre tenue</button>
    </div>`;
  $('#regen').addEventListener('click', generateOutfit);
  $('#saveLook').addEventListener('click', saveLook);
}

let lastOutfit = null;
function saveLook(){
  if(!lastOutfit) return;
  const btn = $('#saveLook');
  state.saved.unshift({ id:Date.now().toString(36), date:Date.now(), ...lastOutfit });
  save();
  btn.classList.add('saved'); btn.textContent = '✓ Ajoutée au Lookbook'; btn.disabled = true;
  toast('Tenue sauvegardée 📔');
}

/* ---------- lookbook ---------- */
function renderLookbook(){
  const list = $('#lookList'), empty = $('#lookEmpty');
  $('#lookCount').textContent = `${state.saved.length} tenue${state.saved.length>1?'s':''}`;
  if(!state.saved.length){ list.innerHTML=''; empty.hidden=false; return; }
  empty.hidden = true;

  const byId = Object.fromEntries(state.items.map(i => [i.id, i]));
  list.innerHTML = state.saved.map((o,idx)=>{
    const chips = (o.pieceIds||[]).map(id => {
      const it = byId[id];
      if(!it) return `<span class="look-chip gone"><span class="e">✕</span>pièce retirée</span>`;
      return `<span class="look-chip" style="--swatch:${it.color.hex}40"><span class="e">${CAT_EMOJI[it.cat]}</span>${esc(it.nom)}</span>`;
    }).join('');
    const tags = [o.occ, o.weather].filter(Boolean).map(t=>`<span class="look-tag">${esc(t)}</span>`).join('');
    return `
      <article class="look-card" style="animation-delay:${idx*40}ms">
        <div class="look-top">
          <div>
            <div class="look-title">${esc(o.titre)}</div>
            <div class="look-sub">${esc(o.vibe)}</div>
            <div class="look-tags">${tags}</div>
          </div>
          <button class="icon-btn" data-dellook="${o.id}" aria-label="Supprimer">✕</button>
        </div>
        <div class="look-strip">${chips}</div>
        ${o.conseil ? `<div class="look-note">${esc(o.conseil)}</div>` : ''}
      </article>`;
  }).join('');

  $$('[data-dellook]', list).forEach(b => b.addEventListener('click', ()=>{
    state.saved = state.saved.filter(o => o.id !== b.dataset.dellook);
    save(); renderLookbook(); toast('Tenue supprimée');
  }));
}

/* ---------- chat ---------- */
const history = [];
$('#chatSend').addEventListener('click', sendChat);
$('#chatInput').addEventListener('keydown', e => { if(e.key==='Enter') sendChat(); });

async function sendChat(){
  const input = $('#chatInput');
  const text = input.value.trim();
  if(!text) return;
  input.value = '';
  addBubble(text, 'user');
  history.push({ role:'user', content:text });

  const typing = addBubble('', 'bot', true);

  try{
    const data = await callAI({
      mode:'advice',
      message:text,
      history:history.slice(-6),
      wardrobe: state.items.map(i => ({ nom:i.nom, cat:i.cat, couleur:i.color.name, saison:i.season })),
    });
    typing.remove();
    const reply = data.reponse || data.text || 'Je n’ai pas de réponse pour l’instant.';
    addBubble(reply, 'bot');
    history.push({ role:'assistant', content:reply });
  }catch(err){
    typing.remove();
    addBubble('Connexion au styliste impossible. Vérifie la fonction Netlify et la clé GROQ_API_KEY.', 'bot');
  }
}

function addBubble(text, who, typing=false){
  const el = document.createElement('div');
  el.className = `bubble ${who}` + (typing ? ' typing' : '');
  if(typing){ el.innerHTML = '<i></i><i></i><i></i>'; }
  else { el.textContent = text; }
  $('#chat').appendChild(el);
  el.scrollIntoView({ behavior:'smooth', block:'end' });
  return el;
}

/* ---------- AI call ---------- */
async function callAI(payload){
  const res = await fetch(AI_ENDPOINT, {
    method:'POST',
    headers:{ 'Content-Type':'application/json' },
    body: JSON.stringify(payload),
  });
  if(!res.ok) throw new Error('AI error ' + res.status);
  return res.json();
}

/* ---------- init ---------- */
load();
syncWeather();
renderCloset();
go('closet');
