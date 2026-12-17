/* ===================== AyFly v2 — 2D + Globe 3D + Live ===================== */
(function(){
"use strict";

const STORE="ayfly_trips_v1";
const AP={}; AIRPORTS.forEach(a=>AP[a.iata]=a);
const R=6371, rad=d=>d*Math.PI/180, deg=r=>r*180/Math.PI;
const HAS_GLOBE = (typeof Globe!=="undefined");

/* ---------- géo ---------- */
function distance(a,b){const dLat=rad(b.lat-a.lat),dLon=rad(b.lon-a.lon);
  const s=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2;
  return Math.round(2*R*Math.asin(Math.sqrt(s)));}
function interp(a,b,f){const φ1=rad(a.lat),λ1=rad(a.lon),φ2=rad(b.lat),λ2=rad(b.lon);
  const d=2*Math.asin(Math.sqrt(Math.sin((φ2-φ1)/2)**2+Math.cos(φ1)*Math.cos(φ2)*Math.sin((λ2-λ1)/2)**2));
  if(d===0)return{lat:a.lat,lon:a.lon};
  const A=Math.sin((1-f)*d)/Math.sin(d),B=Math.sin(f*d)/Math.sin(d);
  const x=A*Math.cos(φ1)*Math.cos(λ1)+B*Math.cos(φ2)*Math.cos(λ2);
  const y=A*Math.cos(φ1)*Math.sin(λ1)+B*Math.cos(φ2)*Math.sin(λ2);
  const z=A*Math.sin(φ1)+B*Math.sin(φ2);
  return{lat:deg(Math.atan2(z,Math.sqrt(x*x+y*y))),lon:deg(Math.atan2(y,x))};}
function bearing(a,b){const φ1=rad(a.lat),φ2=rad(b.lat),Δλ=rad(b.lon-a.lon);
  const y=Math.sin(Δλ)*Math.cos(φ2),x=Math.cos(φ1)*Math.sin(φ2)-Math.sin(φ1)*Math.cos(φ2)*Math.cos(Δλ);
  return(deg(Math.atan2(y,x))+360)%360;}
function gcSegments(a,b,n=96){const pts=[];for(let i=0;i<=n;i++){const p=interp(a,b,i/n);pts.push([p.lat,p.lon]);}
  return splitDateline(pts);}
function splitDateline(pts){const segs=[];let cur=[pts[0]];
  for(let i=1;i<pts.length;i++){if(Math.abs(pts[i][1]-pts[i-1][1])>180){segs.push(cur);cur=[pts[i]];}else cur.push(pts[i]);}
  segs.push(cur);return segs;}
function gcFlown(a,b,frac){const pts=[];const n=96;for(let i=0;i<=n*frac;i++){const p=interp(a,b,i/n);pts.push([p.lat,p.lon]);}return splitDateline(pts);}
function altColor(alt){if(alt==null)return"#9aa7c2";const t=Math.min(1,Math.max(0,alt/12000));
  const c1=[70,214,200],c2=[255,158,44];
  return`rgb(${Math.round(c1[0]+(c2[0]-c1[0])*t)},${Math.round(c1[1]+(c2[1]-c1[1])*t)},${Math.round(c1[2]+(c2[2]-c1[2])*t)})`;}
function altColorA(alt,a){const t=Math.min(1,Math.max(0,(alt||0)/12000));const c1=[70,214,200],c2=[255,158,44];
  return`rgba(${Math.round(c1[0]+(c2[0]-c1[0])*t)},${Math.round(c1[1]+(c2[1]-c1[1])*t)},${Math.round(c1[2]+(c2[2]-c1[2])*t)},${a})`;}
function planeSVG(deg,size,color){return`<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="transform:rotate(${deg}deg);color:${color}">
  <path fill="currentColor" d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>`;}

/* ---------- temps / statut ---------- */
const nowMs=()=>Date.now();
function status(t){const dep=+new Date(t.dep),arr=+new Date(t.arr),n=nowMs();return n<dep?"up":n>arr?"done":"fly";}
function progress(t){const dep=+new Date(t.dep),arr=+new Date(t.arr),n=nowMs();
  if(arr<=dep)return n>=arr?1:0;return Math.min(1,Math.max(0,(n-dep)/(arr-dep)));}
function fmtDur(min){const h=Math.floor(min/60),m=Math.round(min%60);return(h?h+"h":"")+(m<10&&h?"0":"")+m+(h?"":"min");}
function fmtDate(s){return new Date(s).toLocaleDateString("fr-FR",{day:"2-digit",month:"short",year:"numeric"});}
function fmtTime(s){return new Date(s).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});}
const STAT={up:{cls:"up",label:"À venir"},fly:{cls:"fly",label:"En vol"},done:{cls:"done",label:"Arrivé"}};

/* ---------- état ---------- */
let trips=load(), selected=null, anim=null;
let liveOn=false, liveData=[], liveFetching=false, liveTimer=null, liveDebounce=null;
let liveHist=new Map(), liveSelected=null, liveSelectedAc=null, liveFollow=false;
const MAX_TRAIL=22, TRAIL_CAP_2D=600, TRAIL_CAP_3D=220, HIST_TTL=120000;
let viewMode="2d";

function load(){try{const r=JSON.parse(localStorage.getItem(STORE));if(Array.isArray(r))return r;}catch(e){}return seed();}
function save(){localStorage.setItem(STORE,JSON.stringify(trips));}
function uid(){return Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3);}
function seed(){const n=nowMs(),H=36e5,D=864e5;
  const s=[
    {id:uid(),airline:"Air France",num:"AF7642",from:"LYS",to:"CDG",dep:new Date(n-9*D-2*H).toISOString(),arr:new Date(n-9*D-H).toISOString()},
    {id:uid(),airline:"Air France",num:"AF006",from:"CDG",to:"JFK",dep:new Date(n-3*H).toISOString(),arr:new Date(n+5*H).toISOString()},
    {id:uid(),airline:"Emirates",num:"EK074",from:"CDG",to:"DXB",dep:new Date(n+2*D+4*H).toISOString(),arr:new Date(n+2*D+11*H).toISOString()}
  ];localStorage.setItem(STORE,JSON.stringify(s));return s;}

/* helper planes data (lat,lon,hdg) pour vols en cours + focus */
function planeData(focusId,frac){
  const arr=[];
  trips.forEach(t=>{const A=AP[t.from],B=AP[t.to];if(!A||!B)return;
    const st=status(t), isFocus=(t.id===focusId);
    if(st==="up" && !isFocus) return;
    if(st==="done" && !isFocus) return;
    const f=(isFocus&&frac!=null)?frac:progress(t);
    const p=interp(A,B,f),nx=interp(A,B,Math.min(1,f+0.01));
    arr.push({id:t.id,lat:p.lat,lon:p.lon,hdg:bearing(p,nx),focus:isFocus});
  });
  return arr;
}

/* ===================== RENDERER 2D (Leaflet) ===================== */
const R2=(function(){
  let map,layer,planes,focusLayer,liveLayer,liveRenderer,trailLayer,trailRenderer,ready=false,moveCb=null;
  function planeIcon(d,size,color){return L.divIcon({className:"plane-icon",iconSize:[size,size],iconAnchor:[size/2,size/2],html:planeSVG(d,size,color)});}
  function init(){
    if(ready)return;ready=true;
    map=L.map("map",{zoomControl:false,worldCopyJump:true,minZoom:2,maxZoom:9}).setView([30,5],3);
    L.control.zoom({position:"bottomright"}).addTo(map);
    L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
      {attribution:"&copy; OpenStreetMap &copy; CARTO",subdomains:"abcd",maxZoom:19}).addTo(map);
    liveRenderer=L.canvas({padding:.5});trailRenderer=L.canvas({padding:.5});
    layer=L.layerGroup().addTo(map);planes=L.layerGroup().addTo(map);
    focusLayer=L.layerGroup().addTo(map);trailLayer=L.layerGroup().addTo(map);liveLayer=L.layerGroup().addTo(map);
    map.on("moveend zoomend",()=>{if(moveCb)moveCb();});
  }
  return {
    init,
    show(){init();setTimeout(()=>map.invalidateSize(),60);},
    hide(){},
    onMove(cb){moveCb=cb;},
    drawTrips(){init();layer.clearLayers();planes.clearLayers();
      const seen=new Set();
      trips.forEach(t=>{const A=AP[t.from],B=AP[t.to];if(!A||!B)return;
        const dim=selected&&selected!==t.id;
        gcSegments(A,B).forEach(seg=>L.polyline(seg,{color:"#FF9E2C",weight:dim?1:1.6,opacity:dim?.18:.45,dashArray:"1 7",lineCap:"round"}).addTo(layer));
        [A,B].forEach(a=>{if(!seen.has(a.iata)){seen.add(a.iata);
          L.marker([a.lat,a.lon],{icon:L.divIcon({className:"",iconSize:[10,10],iconAnchor:[5,5],html:'<div class="ap-dot"></div>'})}).addTo(layer);
          L.marker([a.lat,a.lon],{icon:L.divIcon({className:"",iconSize:[0,0],html:`<div class="ap-label">${a.iata}</div>`}),interactive:false}).addTo(layer);}});
      });
      planeData(null,null).filter(p=>{const t=trips.find(x=>x.id===p.id);return status(t)==="fly";})
        .forEach(p=>L.marker([p.lat,p.lon],{icon:planeIcon(p.hdg,24,"#FF9E2C"),zIndexOffset:500}).addTo(planes).on("click",()=>select(p.id)));
    },
    focus(t,frac){init();focusLayer.clearLayers();const A=AP[t.from],B=AP[t.to];if(!A||!B)return;
      const st=status(t),f=(frac!=null?frac:progress(t));
      gcSegments(A,B).forEach(seg=>L.polyline(seg,{color:"#FF7A18",weight:3,opacity:.9,lineCap:"round"}).addTo(focusLayer));
      gcFlown(A,B,f).forEach(seg=>{if(seg.length>1)L.polyline(seg,{color:"#FFD27A",weight:3.5,opacity:1,lineCap:"round"}).addTo(focusLayer);});
      L.circleMarker([A.lat,A.lon],{radius:5,color:"#fff",weight:2,fillColor:"#FF9E2C",fillOpacity:1}).addTo(focusLayer);
      L.circleMarker([B.lat,B.lon],{radius:5,color:"#fff",weight:2,fillColor:st==="done"?"#39D98A":"#FF9E2C",fillOpacity:1}).addTo(focusLayer);
      if(st!=="up"){const p=interp(A,B,f),nx=interp(A,B,Math.min(1,f+0.01));
        L.marker([p.lat,p.lon],{icon:planeIcon(bearing(p,nx),30,"#FFE9C7"),zIndexOffset:1000}).addTo(focusLayer);}
    },
    clearFocus(){if(focusLayer)focusLayer.clearLayers();},
    flyTo(t){init();const A=AP[t.from],B=AP[t.to];if(!A||!B)return;
      map.flyToBounds(L.latLngBounds([A.lat,A.lon],[B.lat,B.lon]).pad(.45),{duration:.7});},
    drawLive(list){init();liveLayer.clearLayers();
      list.slice(0,900).forEach(f=>{
        const sel=f.icao===liveSelected;
        const m=L.circleMarker([f.lat,f.lon],{renderer:liveRenderer,radius:sel?5.5:3.2,
          weight:sel?1.5:0,color:"#fff",fillColor:sel?"#FFE9C7":altColor(f.gnd?0:f.alt),fillOpacity:.95});
        m.bindTooltip(`✈ ${f.cs||f.icao}${f.alt!=null?" · "+Math.round(f.alt)+" m":""}`,{direction:"top",className:"mono"});
        m.on("click",ev=>{L.DomEvent.stop(ev);selectLive(f);});
        m.addTo(liveLayer);});
    },
    clearLive(){if(liveLayer)liveLayer.clearLayers();},
    drawTrails(trails){init();trailLayer.clearLayers();
      trails.forEach(tr=>{const sel=tr.icao===liveSelected;
        splitDateline(tr.pts.map(p=>[p.lat,p.lon])).forEach(seg=>{if(seg.length>1)
          L.polyline(seg,{renderer:trailRenderer,color:sel?"#FFE9C7":altColor(tr.alt),
            weight:sel?3:1.2,opacity:sel?.95:.3,lineCap:"round"}).addTo(trailLayer);});});
    },
    clearTrails(){if(trailLayer)trailLayer.clearLayers();},
    followLive(ac){init();map.panTo([ac.lat,ac.lon],{animate:true,duration:.6});},
    flyToLive(ac){init();map.flyTo([ac.lat,ac.lon],Math.max(map.getZoom(),5),{duration:.7});},
    viewBBox(){init();const b=map.getBounds();
      return{lamin:Math.max(-89,b.getSouth()),lamax:Math.min(89,b.getNorth()),
             lomin:Math.max(-180,b.getWest()),lomax:Math.min(180,b.getEast())};}
  };
})();

/* ===================== RENDERER 3D (globe.gl) ===================== */
const R3=(function(){
  const NIGHT="https://unpkg.com/three-globe/example/img/earth-night.jpg";
  const TOPO="https://unpkg.com/three-globe/example/img/earth-topology.png";
  const SKY="https://unpkg.com/three-globe/example/img/night-sky.png";
  let g=null,ready=false,moveCb=null;
  function init(){
    if(ready||!HAS_GLOBE)return;ready=true;
    g=Globe()(document.getElementById("globe"))
      .width(window.innerWidth).height(window.innerHeight)
      .globeImageUrl(NIGHT).bumpImageUrl(TOPO).backgroundImageUrl(SKY)
      .showAtmosphere(true).atmosphereColor("#ffae5c").atmosphereAltitude(.16)
      .arcStartLat(d=>d.sLat).arcStartLng(d=>d.sLng).arcEndLat(d=>d.eLat).arcEndLng(d=>d.eLng)
      .arcColor(d=>d.color).arcStroke(.6).arcDashLength(.5).arcDashGap(.22)
      .arcDashAnimateTime(d=>d.anim).arcAltitudeAutoScale(.45).arcsTransitionDuration(0)
      .labelLat(d=>d.lat).labelLng(d=>d.lon).labelText(d=>d.iata).labelSize(.55)
      .labelDotRadius(.34).labelColor(()=>"rgba(255,205,140,.95)").labelResolution(1).labelAltitude(.005)
      .pointLat(d=>d.lat).pointLng(d=>d.lon).pointColor(d=>d.icao===liveSelected?"#FFFFFF":altColor(d.gnd?0:d.alt))
      .pointAltitude(d=>Math.min(1,Math.max(0,(d.alt||0)/12000))*.1+.003).pointRadius(d=>d.icao===liveSelected?.34:.16).pointResolution(3)
      .pointLabel(d=>`<div style="font-family:'JetBrains Mono',monospace;font-size:11px;background:rgba(8,12,22,.92);border:1px solid rgba(255,255,255,.12);border-radius:8px;padding:6px 9px">
        <b style="color:#FF9E2C">✈ ${d.cs||d.icao}</b><br>${d.country||""}<br>${d.alt!=null?Math.round(d.alt)+" m":"—"} · ${d.vel!=null?Math.round(d.vel*3.6)+" km/h":"—"}</div>`)
      .htmlLat(d=>d.lat).htmlLng(d=>d.lon).htmlAltitude(.012).htmlElementsTransitionDuration(0)
      .htmlElement(d=>{const el=document.createElement("div");el.className="plane-icon";
        el.innerHTML=planeSVG(d.hdg,d.focus?30:24,d.focus?"#FFE9C7":"#FF9E2C");el.style.pointerEvents="none";return el;});
    g.pathPoints(d=>d.pts3).pathPointLat(p=>p[0]).pathPointLng(p=>p[1]).pathPointAlt(p=>p[2])
     .pathColor(d=>d.col).pathStroke(d=>d.stroke).pathResolution(2).pathTransitionDuration(0)
     .onPointClick(p=>{if(p)selectLive(p);});
    g.controls().autoRotate=true;g.controls().autoRotateSpeed=.28;
    g.pointOfView({lat:30,lng:5,altitude:2.4},0);
    g.onZoom(()=>{if(moveCb)moveCb();});
  }
  function tripArcs(){return trips.map(t=>{const A=AP[t.from],B=AP[t.to];if(!A||!B)return null;
    const dim=selected&&selected!==t.id;
    return{sLat:A.lat,sLng:A.lon,eLat:B.lat,eLng:B.lon,anim:status(t)==="done"?0:2600,
      color:dim?["rgba(255,158,44,.12)","rgba(255,158,44,.2)"]:["rgba(255,158,44,.25)","rgba(255,122,24,.95)"]};}).filter(Boolean);}
  function tripLabels(){const seen=new Set(),out=[];
    trips.forEach(t=>[AP[t.from],AP[t.to]].forEach(a=>{if(a&&!seen.has(a.iata)){seen.add(a.iata);out.push(a);}}));return out;}
  return {
    init,
    show(){init();if(g){g.width(window.innerWidth).height(window.innerHeight);}},
    hide(){},
    onMove(cb){moveCb=cb;},
    available(){return HAS_GLOBE;},
    resize(){if(g)g.width(window.innerWidth).height(window.innerHeight);},
    drawTrips(){init();if(!g)return;g.arcsData(tripArcs());g.labelsData(tripLabels());
      g.htmlElementsData(planeData(selected,null));if(g.controls())g.controls().autoRotate=!selected&&!liveOn;},
    focus(t,frac){init();if(!g)return;g.arcsData(tripArcs());g.htmlElementsData(planeData(t.id,frac));},
    clearFocus(){init();if(!g)return;g.htmlElementsData(planeData(null,null));},
    flyTo(t){init();if(!g)return;const A=AP[t.from],B=AP[t.to];if(!A||!B)return;const m=interp(A,B,.5);
      g.controls().autoRotate=false;g.pointOfView({lat:m.lat,lng:m.lon,altitude:1.7},800);},
    drawLive(list){init();if(!g)return;g.pointsData(list.slice(0,1200));},
    clearLive(){init();if(!g)return;g.pointsData([]);},
    drawTrails(trails){init();if(!g)return;
      g.pathsData(trails.map(tr=>{const sel=tr.icao===liveSelected;
        return{pts3:tr.pts.map(p=>[p.lat,p.lon,Math.min(1,Math.max(0,(p.alt||0)/12000))*.1+.003]),
          col:sel?["rgba(255,233,199,.95)","rgba(255,158,44,.95)"]:[altColorA(tr.alt,.06),altColorA(tr.alt,.55)],
          stroke:sel?2.4:.7};}));},
    clearTrails(){init();if(!g)return;g.pathsData([]);},
    followLive(ac){init();if(!g)return;const p=g.pointOfView();g.pointOfView({lat:ac.lat,lng:ac.lon,altitude:p.altitude},600);},
    flyToLive(ac){init();if(!g)return;g.controls().autoRotate=false;g.pointOfView({lat:ac.lat,lng:ac.lon,altitude:1.0},800);},
    viewBBox(){init();if(!g)return{lamin:-85,lamax:85,lomin:-180,lomax:180};
      const p=g.pointOfView();const span=Math.min(80,Math.max(8,p.altitude*55));
      return{lamin:Math.max(-89,p.lat-span/2),lamax:Math.min(89,p.lat+span/2),
             lomin:Math.max(-180,p.lng-span/2),lomax:Math.min(180,p.lng+span/2)};}
  };
})();

let view=R2;
R2.onMove(scheduleLive); if(HAS_GLOBE)R3.onMove(scheduleLive);

/* ===================== LISTE / STATS / DÉTAIL (partagés) ===================== */
const $list=document.getElementById("list"),$count=document.getElementById("count");
let query="";
function flightCard(t){const A=AP[t.from],B=AP[t.to];if(!A||!B)return"";
  const st=STAT[status(t)],pr=progress(t),d=distance(A,B);
  const durMin=Math.max(0,(+new Date(t.arr)-+new Date(t.dep))/6e4);
  let prog="";if(status(t)==="fly")prog=`<div class="prog"><div class="bar"><div class="fill" style="width:${(pr*100).toFixed(0)}%"></div></div>
    <div class="meta"><span>${(pr*100).toFixed(0)} %</span><span>${fmtDur(durMin*(1-pr))} restant</span></div></div>`;
  return`<div class="flight ${selected===t.id?"active":""}" data-id="${t.id}">
    <div class="f-top"><div class="f-air">${t.airline||"Vol"} <span class="f-num">${t.num||""}</span></div><span class="badge ${st.cls}">${st.label}</span></div>
    <div class="route"><div class="ep"><div class="code">${A.iata}</div><div class="city">${A.city}</div></div>
      <div class="line"><div class="dist">${d.toLocaleString("fr-FR")} km</div><div class="track"></div><div class="pl">✈</div></div>
      <div class="ep r"><div class="code">${B.iata}</div><div class="city">${B.city}</div></div></div>${prog}</div>`;}
function renderList(){let arr=[...trips];const o={fly:0,up:1,done:2};
  arr.sort((a,b)=>{const sa=o[status(a)],sb=o[status(b)];return sa!==sb?sa-sb:new Date(b.dep)-new Date(a.dep);});
  if(query){const q=query.toLowerCase();arr=arr.filter(t=>{const A=AP[t.from],B=AP[t.to];
    return(t.airline||"").toLowerCase().includes(q)||(t.num||"").toLowerCase().includes(q)||t.from.toLowerCase().includes(q)||t.to.toLowerCase().includes(q)||(A&&A.city.toLowerCase().includes(q))||(B&&B.city.toLowerCase().includes(q));});}
  $count.textContent=arr.length;
  if(!arr.length){$list.innerHTML=`<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg><p>${query?"Aucun vol trouvé.":"Aucun vol enregistré.<br>Touchez + pour ajouter un voyage."}</p></div>`;return;}
  $list.innerHTML=arr.map(flightCard).join("");
  $list.querySelectorAll(".flight").forEach(el=>el.onclick=()=>select(el.dataset.id));}
function renderStats(){let km=0,mins=0;const c=new Set();
  trips.forEach(t=>{const A=AP[t.from],B=AP[t.to];if(!A||!B)return;km+=distance(A,B);c.add(A.country);c.add(B.country);mins+=Math.max(0,(+new Date(t.arr)-+new Date(t.dep))/6e4);});
  document.getElementById("st-flights").textContent=trips.length;
  document.getElementById("st-km").textContent=km>=1000?(km/1000).toFixed(1)+"k":km;
  document.getElementById("st-countries").textContent=c.size;
  document.getElementById("st-hours").textContent=Math.round(mins/60)+"h";}

const $detail=document.getElementById("detail");
function select(id){if(selected===id)return;selected=id;clearLiveSel(true);stopAnim();
  renderList();view.drawTrips();
  const t=trips.find(x=>x.id===id);if(!t){closeDetail();return;}
  view.flyTo(t);view.focus(t);renderDetail(t);$detail.classList.add("show");}
function clearLiveSel(redraw){liveSelected=null;liveSelectedAc=null;liveFollow=false;
  if(redraw&&liveOn){view.drawLive(liveData);drawTrailsNow();}}
function closeDetail(){if(liveSelected)clearLiveSel(true);
  selected=null;stopAnim();view.clearFocus();$detail.classList.remove("show");renderList();view.drawTrips();}
function renderDetail(t){const A=AP[t.from],B=AP[t.to],st=STAT[status(t)],pr=progress(t),d=distance(A,B);
  const durMin=Math.max(0,(+new Date(t.arr)-+new Date(t.dep))/6e4),speed=durMin>0?Math.round(d/(durMin/60)):0;
  $detail.innerHTML=`<div class="d-head"><button class="icon-btn close" id="d-close">✕</button>
    <div class="air">${t.airline||"Vol"} · <span class="mono">${t.num||"—"}</span></div>
    <div class="big"><span class="code">${A.iata}</span><span class="arrow">→</span><span class="code">${B.iata}</span></div>
    <div class="sub">${A.city} (${A.country}) → ${B.city} (${B.country})</div></div>
    <div class="d-body"><div class="live"><span class="badge ${st.cls}">${st.label}</span>${status(t)==="fly"?'<span class="mono" style="font-size:11px;color:var(--muted)">vol en cours</span>':""}</div>
    ${status(t)!=="up"?`<div class="d-prog"><div class="bar"><div class="fill" id="d-fill" style="width:${(pr*100).toFixed(1)}%"></div></div>
      <div class="meta"><span id="d-pct">${(pr*100).toFixed(0)} %</span><span>${status(t)==="done"?"Trajet terminé":fmtDur(durMin*(1-pr))+" restant"}</span></div></div>`:""}
    <div class="d-grid" style="margin-top:14px">
      <div class="cell"><div class="k">Distance</div><div class="v">${d.toLocaleString("fr-FR")} <span style="font-size:11px;color:var(--muted)">km</span></div></div>
      <div class="cell"><div class="k">Durée</div><div class="v">${fmtDur(durMin)}</div></div>
      <div class="cell"><div class="k">Départ</div><div class="v" style="font-size:14px">${fmtTime(t.dep)}</div><div style="font-size:10px;color:var(--muted);margin-top:3px" class="mono">${fmtDate(t.dep)}</div></div>
      <div class="cell"><div class="k">Arrivée</div><div class="v" style="font-size:14px">${fmtTime(t.arr)}</div><div style="font-size:10px;color:var(--muted);margin-top:3px" class="mono">${fmtDate(t.arr)}</div></div>
      <div class="cell full"><div class="k">Vitesse sol moyenne</div><div class="v">${speed.toLocaleString("fr-FR")} <span style="font-size:11px;color:var(--muted)">km/h</span></div></div></div>
    <div class="d-actions"><button class="btn amber" id="d-replay">▶ Rejouer le vol</button><button class="btn danger" id="d-del" title="Supprimer">🗑</button></div></div>`;
  document.getElementById("d-close").onclick=closeDetail;
  document.getElementById("d-del").onclick=()=>removeTrip(t.id);
  document.getElementById("d-replay").onclick=()=>replay(t);}

/* ---------- animation rejouer ---------- */
function stopAnim(){if(anim){cancelAnimationFrame(anim);anim=null;}}
function replay(t){stopAnim();const dur=7000,t0=performance.now();
  const fill=document.getElementById("d-fill"),pct=document.getElementById("d-pct");
  const step=tm=>{let f=Math.min(1,(tm-t0)/dur);const e=f<.5?2*f*f:1-Math.pow(-2*f+2,2)/2;
    view.focus(t,e);if(fill)fill.style.width=(e*100).toFixed(1)+"%";if(pct)pct.textContent=(e*100).toFixed(0)+" %";
    if(f<1)anim=requestAnimationFrame(step);else{anim=null;view.focus(t);
      if(fill)fill.style.width=(progress(t)*100).toFixed(1)+"%";if(pct)pct.textContent=(progress(t)*100).toFixed(0)+" %";}};
  anim=requestAnimationFrame(step);}

/* ===================== AJOUT / SUPPRESSION ===================== */
function resolveAirport(v){if(!v)return null;const code=v.trim().slice(0,3).toUpperCase();
  if(AP[code])return AP[code];const q=v.trim().toLowerCase();
  return AIRPORTS.find(a=>a.city.toLowerCase()===q)||AIRPORTS.find(a=>a.city.toLowerCase().includes(q)||a.name.toLowerCase().includes(q))||null;}
const $modal=document.getElementById("modal-overlay");
function openModal(){$modal.classList.add("show");const d=new Date(),p=n=>String(n).padStart(2,"0");
  document.getElementById("m-dep").value=`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  const d2=new Date(d.getTime()+72e5);document.getElementById("m-arr").value=`${d2.getFullYear()}-${p(d2.getMonth()+1)}-${p(d2.getDate())}T${p(d2.getHours())}:${p(d2.getMinutes())}`;}
function closeModal(){$modal.classList.remove("show");document.getElementById("m-err").textContent="";["m-air","m-num","m-from","m-to"].forEach(i=>document.getElementById(i).value="");}
function addTrip(){const air=document.getElementById("m-air").value.trim(),num=document.getElementById("m-num").value.trim();
  const A=resolveAirport(document.getElementById("m-from").value),B=resolveAirport(document.getElementById("m-to").value);
  const dep=document.getElementById("m-dep").value,arr=document.getElementById("m-arr").value,err=document.getElementById("m-err");
  if(!A){err.textContent="Aéroport de départ introuvable.";return;}
  if(!B){err.textContent="Aéroport d'arrivée introuvable.";return;}
  if(A.iata===B.iata){err.textContent="Départ et arrivée identiques.";return;}
  if(!dep||!arr){err.textContent="Renseignez les dates.";return;}
  if(new Date(arr)<=new Date(dep)){err.textContent="L'arrivée doit suivre le départ.";return;}
  trips.push({id:uid(),airline:air||"Vol",num,from:A.iata,to:B.iata,dep:new Date(dep).toISOString(),arr:new Date(arr).toISOString()});
  save();closeModal();refresh();}
function removeTrip(id){trips=trips.filter(t=>t.id!==id);save();if(selected===id)closeDetail();else refresh();}

/* ===================== EXPORT / IMPORT ===================== */
function exportJSON(){const b=new Blob([JSON.stringify(trips,null,2)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(b);a.download="ayfly-vols.json";a.click();URL.revokeObjectURL(a.href);}
function importJSON(file){const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);
  if(Array.isArray(d)){d.forEach(t=>{if(t.from&&t.to&&t.dep&&t.arr)trips.push({...t,id:t.id||uid()});});save();refresh();}}
  catch(e){alert("Fichier JSON invalide.");}};r.readAsText(file);}

/* ===================== FLUX LIVE (OpenSky via Netlify) ===================== */
const $bar=document.getElementById("live-bar"),$lvCount=document.getElementById("lv-count"),$lvStatus=document.getElementById("lv-status");
function setLiveStatus(txt,spin){$lvStatus.innerHTML=(spin?'<span class="spin"></span> ':"")+txt;}
function scheduleLive(){if(!liveOn)return;clearTimeout(liveDebounce);liveDebounce=setTimeout(fetchLive,650);}
function bboxQS(bb){return`lamin=${bb.lamin.toFixed(3)}&lomin=${bb.lomin.toFixed(3)}&lamax=${bb.lamax.toFixed(3)}&lomax=${bb.lomax.toFixed(3)}`;}
function parseStates(d){const s=Array.isArray(d.states)?d.states:[];
  return s.filter(x=>x[5]!=null&&x[6]!=null).map(x=>({icao:x[0],cs:(x[1]||"").trim(),country:x[2],lon:x[5],lat:x[6],alt:x[13]!=null?x[13]:x[7],vel:x[9],hdg:x[10],gnd:x[8],vr:x[11],sq:x[14]}));}
async function fetchLive(){if(!liveOn||liveFetching)return;liveFetching=true;
  const bb=view.viewBBox();setLiveStatus("actualisation…",true);$bar.classList.remove("err");
  let flights=null,src="proxy",auth=false;
  try{
    // 1) proxy Netlify
    try{
      const r=await fetch(`/os/apps/ayfly/api/flights?${bboxQS(bb)}`);
      const ct=r.headers.get("content-type")||"";
      if(ct.includes("application/json")){const data=await r.json();
        if(data.error)throw new Error(data.message||data.error);
        flights=data.flights||[];auth=!!data.auth;}
      else throw new Error("proxy_absent");
    }catch(e1){
      if(e1.message&&e1.message!=="proxy_absent"&&e1.message!=="Failed to fetch")throw e1;
      // 2) repli : OpenSky direct (peut être bloqué par CORS)
      src="direct";
      const r2=await fetch(`https://opensky-network.org/api/states/all?${bboxQS(bb)}`);
      if(!r2.ok)throw new Error("OpenSky HTTP "+r2.status);
      flights=parseStates(await r2.json());
    }
    liveData=flights;updateHistories(flights);view.drawLive(liveData);drawTrailsNow();
    if(liveSelected){const upd=flights.find(f=>f.icao===liveSelected);
      if(upd){liveSelectedAc=upd;renderLiveDetail(upd);if(liveFollow)view.followLive(upd);}
      else if(liveSelectedAc)renderLiveDetail(liveSelectedAc,true);}
    $lvCount.textContent=liveData.length.toLocaleString("fr-FR");
    const tag=src==="direct"?" · direct":(auth?" · OAuth2":" · anon");
    setLiveStatus("maj "+new Date().toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit",second:"2-digit"})+tag,false);
  }catch(e){$bar.classList.add("err");$lvCount.textContent="—";
    setLiveStatus("flux indisponible · "+(e.message||"erreur"),false);}
  finally{liveFetching=false;}}

/* ---------- historique & trails ---------- */
function updateHistories(flights){const t=Date.now();
  flights.forEach(f=>{let h=liveHist.get(f.icao);if(!h){h={pts:[],last:0};liveHist.set(f.icao,h);}
    const cap=(f.icao===liveSelected)?MAX_TRAIL*3:MAX_TRAIL;const last=h.pts[h.pts.length-1];
    if(!last||Math.abs(last.lat-f.lat)>1e-4||Math.abs(last.lon-f.lon)>1e-4){
      h.pts.push({lat:f.lat,lon:f.lon,alt:f.alt,t});if(h.pts.length>cap)h.pts=h.pts.slice(-cap);}
    h.last=t;});
  liveHist.forEach((h,icao)=>{if(t-h.last>HIST_TTL&&icao!==liveSelected)liveHist.delete(icao);});}
function buildTrails(){const arr=[];
  liveHist.forEach((h,icao)=>{if(h.pts.length>=2){arr.push({icao,pts:h.pts,alt:h.pts[h.pts.length-1].alt});}});
  arr.sort((a,b)=>((b.icao===liveSelected)-(a.icao===liveSelected))||b.pts.length-a.pts.length);return arr;}
function drawTrailsNow(){const cap=viewMode==="3d"?TRAIL_CAP_3D:TRAIL_CAP_2D;view.drawTrails(buildTrails().slice(0,cap));}

/* ---------- clic sur un avion live ---------- */
async function selectLive(ac){if(!ac)return;
  if(selected){selected=null;view.clearFocus();view.drawTrips();}
  liveSelected=ac.icao;liveSelectedAc=ac;renderList();
  view.drawLive(liveData);renderLiveDetail(ac);$detail.classList.add("show");view.flyToLive(ac);
  try{const r=await fetch(`/os/apps/ayfly/api/flights?icao24=${encodeURIComponent(ac.icao)}`);
    if((r.headers.get("content-type")||"").includes("application/json")){const d=await r.json();
      if(d.track&&d.track.length){
        const seeded=d.track.filter(p=>p.lat!=null&&p.lon!=null).map(p=>({lat:p.lat,lon:p.lon,alt:p.alt,t:(p.t||0)*1000}));
        const h=liveHist.get(ac.icao)||{pts:[],last:0};
        h.pts=seeded.concat(h.pts).slice(-MAX_TRAIL*3);h.last=Date.now();liveHist.set(ac.icao,h);}}
  }catch(e){}
  drawTrailsNow();}
function renderLiveDetail(ac,stale){const onG=ac.gnd,alt=ac.alt,fl=alt!=null?Math.round(alt*3.28084/100):null;
  const kmh=ac.vel!=null?Math.round(ac.vel*3.6):null,vr=ac.vr;
  const vrTxt=vr==null?"—":((vr>0.3?"↑ ":vr<-0.3?"↓ ":"")+Math.abs(Math.round(vr))+" m/s");
  $detail.innerHTML=`<div class="d-head"><button class="icon-btn close" id="d-close">✕</button>
    <div class="air">avion en direct${stale?' · <span style="color:var(--red)">hors de portée</span>':""}</div>
    <div class="big"><span class="code" style="font-size:26px">${ac.cs||ac.icao}</span></div>
    <div class="sub">${ac.country||""} · <span class="mono">${ac.icao}</span>${ac.sq?` · squawk ${ac.sq}`:""}</div></div>
    <div class="d-body"><div class="live"><span class="badge ${onG?"gnd":"fly"}">${onG?"Au sol":"En vol"}</span></div>
    <div class="d-grid">
      <div class="cell"><div class="k">Altitude</div><div class="v">${alt!=null?Math.round(alt).toLocaleString("fr-FR"):"—"} <span style="font-size:11px;color:var(--muted)">m</span></div>${fl!=null?`<div class="mono" style="font-size:10px;color:var(--muted);margin-top:3px">FL${String(fl).padStart(3,"0")}</div>`:""}</div>
      <div class="cell"><div class="k">Vitesse sol</div><div class="v">${kmh!=null?kmh.toLocaleString("fr-FR"):"—"} <span style="font-size:11px;color:var(--muted)">km/h</span></div></div>
      <div class="cell"><div class="k">Cap</div><div class="v">${ac.hdg!=null?Math.round(ac.hdg)+"°":"—"}</div></div>
      <div class="cell"><div class="k">Vitesse vert.</div><div class="v" style="font-size:15px">${vrTxt}</div></div>
      <div class="cell full"><div class="k">Position</div><div class="v" style="font-size:13px">${ac.lat.toFixed(3)}, ${ac.lon.toFixed(3)}</div></div></div>
    <div class="d-actions">
      <button class="btn ${liveFollow?"on":""}" id="lv-follow">${liveFollow?"◉ Suivi actif":"⌖ Suivre"}</button>
      <button class="btn" id="lv-fr" title="Ouvrir dans FlightRadar24">↗ FR24</button></div></div>`;
  document.getElementById("d-close").onclick=closeDetail;
  document.getElementById("lv-follow").onclick=()=>{liveFollow=!liveFollow;renderLiveDetail(liveSelectedAc||ac);if(liveFollow&&liveSelectedAc)view.followLive(liveSelectedAc);};
  document.getElementById("lv-fr").onclick=()=>window.open(`https://www.flightradar24.com/data/aircraft/${ac.icao}`,"_blank");}
function setLive(on){liveOn=on;const btn=document.getElementById("live-btn");
  btn.classList.toggle("on",on);$bar.classList.toggle("show",on);
  if(on){fetchLive();liveTimer=setInterval(()=>{if(!liveFetching)fetchLive();},20000);
    if(viewMode==="3d"&&R3.available())R3.init();}
  else{clearInterval(liveTimer);liveTimer=null;liveData=[];liveHist.clear();clearLiveSel(false);
    view.clearLive();view.clearTrails();
    if(viewMode==="3d"&&R3.available())R3.drawTrips();else R2.drawTrips();}}

/* ===================== BASCULE VUE ===================== */
function setView(mode){
  if(mode===viewMode)return;
  if(mode==="3d"&&!R3.available()){alert("Le globe 3D n'a pas pu se charger (script globe.gl). Vérifiez votre connexion.");return;}
  viewMode=mode;document.body.classList.toggle("view-3d",mode==="3d");
  document.querySelectorAll("#view-seg button").forEach(b=>b.classList.toggle("on",b.dataset.view===mode));
  view=(mode==="3d")?R3:R2;view.show();
  view.drawTrips();
  if(selected){const t=trips.find(x=>x.id===selected);if(t){view.flyTo(t);view.focus(t);}}
  if(liveOn){view.drawLive(liveData);drawTrailsNow();scheduleLive();
    if(liveSelected&&liveSelectedAc)view.flyToLive(liveSelectedAc);}
}

/* ===================== RENDU GLOBAL ===================== */
function refresh(){renderList();renderStats();view.drawTrips();
  if(selected){const t=trips.find(x=>x.id===selected);if(t)view.focus(t);else closeDetail();}
  if(liveOn){view.drawLive(liveData);drawTrailsNow();}}

/* ===================== BINDINGS ===================== */
document.getElementById("add-btn").onclick=openModal;
document.getElementById("m-cancel").onclick=closeModal;
document.getElementById("m-add").onclick=addTrip;
$modal.onclick=e=>{if(e.target===$modal)closeModal();};
document.getElementById("m-swap").onclick=()=>{const f=document.getElementById("m-from"),t=document.getElementById("m-to");[f.value,t.value]=[t.value,f.value];};
document.getElementById("export-btn").onclick=exportJSON;
document.getElementById("import-btn").onclick=()=>document.getElementById("import-file").click();
document.getElementById("import-file").onchange=e=>{if(e.target.files[0])importJSON(e.target.files[0]);e.target.value="";};
document.getElementById("search-in").oninput=e=>{query=e.target.value;renderList();};
document.getElementById("live-btn").onclick=()=>setLive(!liveOn);
document.querySelectorAll("#view-seg button").forEach(b=>b.onclick=()=>setView(b.dataset.view));
if(!HAS_GLOBE){const b=document.querySelector('#view-seg button[data-view="3d"]');if(b){b.disabled=true;b.title="globe.gl indisponible";}}
const panel=document.getElementById("panel");
document.getElementById("panel-head").onclick=e=>{if(window.innerWidth<=880&&!e.target.closest(".head-actions"))panel.classList.toggle("collapsed");};
document.getElementById("airports-dl").innerHTML=AIRPORTS.map(a=>`<option value="${a.iata} · ${a.city}">${a.name} — ${a.country}</option>`).join("");
window.addEventListener("resize",()=>{if(viewMode==="3d")R3.resize();});

setInterval(()=>{if(anim)return;renderList();renderStats();view.drawTrips();
  if(selected){const t=trips.find(x=>x.id===selected);if(t){view.focus(t);renderDetail(t);}}},30000);

refresh();
})();
