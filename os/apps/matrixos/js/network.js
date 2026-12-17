/* ============================================================
   network.js — animated data-flow canvas (abstract world map)
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  const canvas = MX.$('#network-canvas');
  const nodeCounter = MX.$('#net-nodes');
  const packetCounter = MX.$('#net-packets');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // Abstract "continents" as cluster centers (normalized 0..1 coords)
  const CLUSTERS = [
    { x: 0.18, y: 0.42, n: 22, label: 'NA' },  // North America
    { x: 0.30, y: 0.62, n: 12, label: 'SA' },  // South America
    { x: 0.46, y: 0.38, n: 24, label: 'EU' },  // Europe
    { x: 0.52, y: 0.58, n: 16, label: 'AF' },  // Africa
    { x: 0.70, y: 0.42, n: 28, label: 'AS' },  // Asia
    { x: 0.82, y: 0.66, n: 14, label: 'OC' },  // Oceania
  ];

  let W = 0, H = 0, dpr = 1;
  let nodes = [];
  let connections = [];
  let packets = [];
  let packetsPerSec = 0;
  let packetsThisSecond = 0;

  // Mode-aware color palette (read from CSS at runtime)
  const palette = {
    bg:      'rgba(0, 5, 3, 0.32)',
    grid:    'rgba(0, 255, 65, 0.05)',
    line:    'rgba(0, 255, 65, 0.12)',
    node:    'rgba(0, 255, 65',           // alpha appended later
    hubGlow: 'rgba(136, 255, 154',
    hub:     'rgba(170, 255, 184',
    sweep:   'rgba(0, 255, 65, 0.22)',
    packet:  '#88ff9a',
    alt:     '#00e5ff',
    bad:     '#ff1744',
  };

  function refreshPalette() {
    const isZion = document.body.classList.contains('mode-zion');
    if (isZion) {
      palette.bg      = 'rgba(5, 0, 1, 0.32)';
      palette.grid    = 'rgba(255, 23, 68, 0.05)';
      palette.line    = 'rgba(255, 23, 68, 0.14)';
      palette.node    = 'rgba(255, 23, 68';
      palette.hubGlow = 'rgba(255, 120, 145';
      palette.hub     = 'rgba(255, 184, 194';
      palette.sweep   = 'rgba(255, 23, 68, 0.22)';
      palette.packet  = '#ffb8c2';
      palette.alt     = '#ffd166';
      palette.bad     = '#ff1744';
    } else {
      palette.bg      = 'rgba(0, 5, 3, 0.32)';
      palette.grid    = 'rgba(0, 255, 65, 0.05)';
      palette.line    = 'rgba(0, 255, 65, 0.12)';
      palette.node    = 'rgba(0, 255, 65';
      palette.hubGlow = 'rgba(136, 255, 154';
      palette.hub     = 'rgba(170, 255, 184';
      palette.sweep   = 'rgba(0, 255, 65, 0.22)';
      palette.packet  = '#88ff9a';
      palette.alt     = '#00e5ff';
      palette.bad     = '#ff1744';
    }
  }
  refreshPalette();
  // Listen for mode toggle via MutationObserver on body class
  new MutationObserver(refreshPalette).observe(document.body, {
    attributes: true, attributeFilter: ['class'],
  });

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width  = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    W = rect.width;
    H = rect.height;
    buildNetwork();
  }

  function buildNetwork() {
    nodes = [];
    connections = [];
    for (const c of CLUSTERS) {
      const cx = c.x * W;
      const cy = c.y * H;
      const baseRadius = Math.min(W, H) * 0.08;
      for (let i = 0; i < c.n; i++) {
        // gaussian-ish cluster
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.pow(Math.random(), 1.4) * baseRadius;
        nodes.push({
          x: cx + Math.cos(ang) * dist,
          y: cy + Math.sin(ang) * dist,
          r: 0.7 + Math.random() * 1.4,
          pulse: Math.random() * Math.PI * 2,
          pulseSpeed: 0.02 + Math.random() * 0.04,
          hub: i === 0, // first node of each cluster is a hub
          cluster: c.label,
        });
      }
    }
    // connections: pick random pairs, mostly within a moderate distance
    const maxConn = Math.floor(nodes.length * 1.3);
    let attempts = 0;
    while (connections.length < maxConn && attempts < maxConn * 8) {
      attempts++;
      const a = MX.randInt(0, nodes.length - 1);
      const b = MX.randInt(0, nodes.length - 1);
      if (a === b) continue;
      const na = nodes[a];
      const nb = nodes[b];
      const dx = na.x - nb.x;
      const dy = na.y - nb.y;
      const d = Math.hypot(dx, dy);
      const cross = na.cluster !== nb.cluster;
      const maxD = cross ? W * 0.9 : 90;
      if (d > maxD) continue;
      // bias: same-cluster more likely
      if (cross && Math.random() > 0.18) continue;
      connections.push({ a, b, d });
    }
    if (nodeCounter) nodeCounter.textContent = nodes.length;
  }

  function spawnPacket() {
    if (connections.length === 0) return;
    const c = connections[MX.randInt(0, connections.length - 1)];
    const dir = Math.random() < 0.5;
    const r = Math.random();
    const color = r < 0.08 ? palette.bad : (r < 0.23 ? palette.alt : palette.packet);
    packets.push({
      a: dir ? c.a : c.b,
      b: dir ? c.b : c.a,
      t: 0,
      speed: 0.008 + Math.random() * 0.025,
      color,
      life: 1,
    });
    packetsThisSecond++;
  }

  // packet rate
  setInterval(() => {
    packetsPerSec = packetsThisSecond;
    packetsThisSecond = 0;
    if (packetCounter) packetCounter.textContent = MX.formatLargeInt(packetsPerSec * 60); // simulated multiplier
  }, 1000);

  // spawn packets continuously
  function packetLoop() {
    const burst = MX.randInt(1, 4);
    for (let i = 0; i < burst; i++) spawnPacket();
    setTimeout(packetLoop, MX.rand(40, 120));
  }
  packetLoop();

  function drawGrid() {
    ctx.save();
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    const step = 40;
    ctx.beginPath();
    for (let x = 0; x <= W; x += step) {
      ctx.moveTo(x, 0); ctx.lineTo(x, H);
    }
    for (let y = 0; y <= H; y += step) {
      ctx.moveTo(0, y); ctx.lineTo(W, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawSweep(now) {
    const cx = W / 2;
    const cy = H / 2;
    const r = Math.hypot(W, H) * 0.55;
    const angle = (now / 4000) * Math.PI * 2;
    const grad = ctx.createConicGradient
      ? ctx.createConicGradient(angle, cx, cy)
      : null;
    if (grad) {
      grad.addColorStop(0,    palette.sweep);
      grad.addColorStop(0.04, palette.sweep.replace(/[\d.]+\)$/, '0)'));
      grad.addColorStop(1,    palette.sweep.replace(/[\d.]+\)$/, '0)'));
      ctx.save();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function draw(now) {
    // fade trail (slower than rain)
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, W, H);

    drawGrid();
    drawSweep(now);

    // connections
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const c of connections) {
      const na = nodes[c.a];
      const nb = nodes[c.b];
      ctx.moveTo(na.x, na.y);
      ctx.lineTo(nb.x, nb.y);
    }
    ctx.stroke();

    // nodes
    for (const n of nodes) {
      n.pulse += n.pulseSpeed;
      const pulse = 0.5 + 0.5 * Math.sin(n.pulse);

      if (n.hub) {
        // hub glow
        const grad = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, 18);
        grad.addColorStop(0, `${palette.hubGlow}, ${(0.35 + 0.3 * pulse).toFixed(2)})`);
        grad.addColorStop(1, `${palette.hubGlow}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = n.hub
        ? `${palette.hub}, ${(0.85 + 0.15 * pulse).toFixed(2)})`
        : `${palette.node}, ${(0.55 + 0.4 * pulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r * (n.hub ? 2.2 : 1.3), 0, Math.PI * 2);
      ctx.fill();
    }

    // packets
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.t += p.speed;
      if (p.t >= 1) { packets.splice(i, 1); continue; }
      const na = nodes[p.a];
      const nb = nodes[p.b];
      if (!na || !nb) { packets.splice(i, 1); continue; }
      const x = na.x + (nb.x - na.x) * p.t;
      const y = na.y + (nb.y - na.y) * p.t;

      // trail
      ctx.strokeStyle = p.color + '55';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const trailT = Math.max(0, p.t - 0.08);
      ctx.moveTo(
        na.x + (nb.x - na.x) * trailT,
        na.y + (nb.y - na.y) * trailT,
      );
      ctx.lineTo(x, y);
      ctx.stroke();

      // head
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    requestAnimationFrame(draw);
  }

  // init
  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();
  requestAnimationFrame(draw);
})();
