/* ============================================================
   APEX — Game engine
   Multi-track, multi-car, boost, ghost playback, audio.
   Frame-independent physics on HTML5 Canvas.
   ============================================================ */
(function () {
  'use strict';

  const Apex = window.Apex || (window.Apex = {});

  // ============================================================
  // WORLD CONSTANTS
  // ============================================================
  const WORLD_W = 2400, WORLD_H = 1600;
  const TRACK_WIDTH = 110;
  const COLLISION_SCALE = 4;
  const PX_PER_METER = 6;
  const GHOST_FPS = 30;          // ghost samples per second
  const GHOST_INTERVAL = 1 / GHOST_FPS;

  // ============================================================
  // TRACK DEFINITIONS
  // ============================================================
  const TRACKS = [
    {
      id: 'cape',
      name: 'Cape Soleil',
      difficulty: 1,
      length: '1,4 km',
      previewBg: '#cfe5b3',
      asphaltColor: '#3a3a3c',
      palette: {
        grass: '#cfe5b3', grassDark: '#b1cf91', grassDarker: '#94b774',
        asphalt: '#363638', asphaltLight: '#48484a',
      },
      points: [
        { x: 1100, y: 350 }, { x: 1500, y: 340 }, { x: 1800, y: 380 }, { x: 1980, y: 500 },
        { x: 2080, y: 700 }, { x: 2080, y: 950 }, { x: 2000, y: 1180 }, { x: 1800, y: 1300 },
        { x: 1500, y: 1320 }, { x: 1280, y: 1240 }, { x: 1080, y: 1170 }, { x: 880, y: 1240 },
        { x: 600, y: 1300 }, { x: 380, y: 1230 }, { x: 220, y: 1020 }, { x: 180, y: 780 },
        { x: 220, y: 550 }, { x: 340, y: 400 }, { x: 550, y: 330 }, { x: 800, y: 330 },
      ],
      start: { x: 950, yMin: 290, yMax: 410, spawnX: 880, spawnY: 350, spawnAngle: 0 },
      halfway: { x: 1100, y: 1200, r: 220 },
    },
    {
      id: 'foret',
      name: 'Forêt Verte',
      difficulty: 2,
      length: '1,7 km',
      previewBg: '#b8d4a8',
      asphaltColor: '#2c2c2e',
      palette: {
        grass: '#a8c894', grassDark: '#8eb074', grassDarker: '#71945a',
        asphalt: '#2c2c2e', asphaltLight: '#3a3a3c',
      },
      points: [
        { x: 1100, y: 320 }, { x: 1500, y: 310 }, { x: 1850, y: 350 }, { x: 2100, y: 480 },
        { x: 2200, y: 700 }, { x: 2120, y: 920 }, { x: 1900, y: 1020 }, { x: 1650, y: 970 },
        { x: 1500, y: 820 }, { x: 1380, y: 700 }, { x: 1250, y: 720 },
        { x: 1130, y: 870 }, { x: 950, y: 1020 }, { x: 750, y: 1130 }, { x: 520, y: 1200 },
        { x: 300, y: 1140 }, { x: 170, y: 970 }, { x: 140, y: 750 }, { x: 180, y: 530 },
        { x: 290, y: 380 }, { x: 480, y: 290 }, { x: 720, y: 270 }, { x: 900, y: 290 },
      ],
      start: { x: 950, yMin: 260, yMax: 380, spawnX: 880, spawnY: 320, spawnAngle: 0 },
      halfway: { x: 600, y: 1180, r: 220 },
      unlockAfter: 'cape',
    },
    {
      id: 'tempete',
      name: 'Tempête',
      difficulty: 3,
      length: '2,0 km',
      previewBg: '#9fb4c2',
      asphaltColor: '#1c1c1e',
      palette: {
        grass: '#9fb4c2', grassDark: '#83a0b3', grassDarker: '#688aa0',
        asphalt: '#1c1c1e', asphaltLight: '#2c2c2e',
      },
      points: [
        { x: 1100, y: 270 }, { x: 1500, y: 250 }, { x: 1900, y: 290 }, { x: 2200, y: 430 },
        { x: 2280, y: 660 }, { x: 2180, y: 880 }, { x: 1960, y: 970 }, { x: 1700, y: 920 },
        { x: 1530, y: 770 }, { x: 1480, y: 590 }, { x: 1320, y: 510 }, { x: 1100, y: 600 },
        { x: 1000, y: 800 }, { x: 880, y: 1000 }, { x: 680, y: 1180 }, { x: 420, y: 1240 },
        { x: 220, y: 1130 }, { x: 130, y: 920 }, { x: 130, y: 660 }, { x: 200, y: 430 },
        { x: 360, y: 290 }, { x: 620, y: 250 }, { x: 850, y: 260 },
      ],
      start: { x: 950, yMin: 210, yMax: 330, spawnX: 880, spawnY: 270, spawnAngle: 0 },
      halfway: { x: 700, y: 1180, r: 220 },
      unlockAfter: 'foret',
    },
  ];

  // ============================================================
  // CAR DEFINITIONS — stats 1..10 mapped to physics
  // ============================================================
  const CARS = [
    {
      id: 'apex1',
      name: 'Apex 1',
      tag: 'Modèle de série',
      color: '#ff3b30', colorDark: '#c4302b',
      stats: { topSpeed: 7, acceleration: 7, handling: 7, drift: 6 },
    },
    {
      id: 'tempest',
      name: 'Tempest',
      tag: 'Vitesse de pointe',
      color: '#ff9500', colorDark: '#cc7700',
      stats: { topSpeed: 9, acceleration: 7, handling: 5, drift: 5 },
      unlock: { races: 1 },
      unlockHint: 'Termine 1 course',
    },
    {
      id: 'vortex',
      name: 'Vortex',
      tag: 'Tenue de route',
      color: '#007aff', colorDark: '#0051a8',
      stats: { topSpeed: 6, acceleration: 8, handling: 9, drift: 6 },
      unlock: { races: 3 },
      unlockHint: 'Termine 3 courses',
    },
    {
      id: 'phantom',
      name: 'Phantom',
      tag: 'Spécialiste drift',
      color: '#af52de', colorDark: '#7f3aa8',
      stats: { topSpeed: 7, acceleration: 7, handling: 6, drift: 10 },
      unlock: { achievement: 'drifter' },
      unlockHint: 'Succès « Glisseur »',
    },
  ];

  function statsToPhysics(s) {
    return {
      maxSpeed: 260 + s.topSpeed * 26,
      maxReverse: 120 + s.topSpeed * 3,
      acceleration: 200 + s.acceleration * 22,
      braking: 360 + s.acceleration * 12,
      friction: 90,
      turnRate: 1.7 + s.handling * 0.16,
      driftFactor: 0.99 - s.drift * 0.018,
    };
  }

  // Difficulty modifiers
  function difficultyMod(diff) {
    if (diff === 'casual') return { boostFill: 1.4, gripBonus: 1.05, offDragMult: 0.7 };
    if (diff === 'pro')    return { boostFill: 0.7, gripBonus: 0.92, offDragMult: 1.4 };
    return { boostFill: 1.0, gripBonus: 1.0, offDragMult: 1.0 };
  }

  // ============================================================
  // CATMULL-ROM SMOOTHING
  // ============================================================
  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return {
      x: 0.5 * ((2*p1.x) + (-p0.x+p2.x)*t + (2*p0.x-5*p1.x+4*p2.x-p3.x)*t2 + (-p0.x+3*p1.x-3*p2.x+p3.x)*t3),
      y: 0.5 * ((2*p1.y) + (-p0.y+p2.y)*t + (2*p0.y-5*p1.y+4*p2.y-p3.y)*t2 + (-p0.y+3*p1.y-3*p2.y+p3.y)*t3),
    };
  }
  function smoothPath(points, segs) {
    const out = [];
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p0 = points[(i-1+n)%n], p1 = points[i], p2 = points[(i+1)%n], p3 = points[(i+2)%n];
      for (let j = 0; j < segs; j++) out.push(catmull(p0, p1, p2, p3, j/segs));
    }
    return out;
  }

  // ============================================================
  // BUILD TRACK CACHES
  // ============================================================
  const trackCache = {};

  function buildTrack(track) {
    if (trackCache[track.id]) return trackCache[track.id];

    const smooth = smoothPath(track.points, 18);
    const palette = track.palette;

    const tc = document.createElement('canvas');
    tc.width = WORLD_W; tc.height = WORLD_H;
    const g = tc.getContext('2d');

    g.fillStyle = palette.grass;
    g.fillRect(0, 0, WORLD_W, WORLD_H);

    // Organic noise on grass
    for (let i = 0; i < 1500; i++) {
      const x = Math.random() * WORLD_W;
      const y = Math.random() * WORLD_H;
      const r = 1 + Math.random() * 2.4;
      g.fillStyle = Math.random() < 0.6 ? palette.grassDark : palette.grassDarker;
      g.globalAlpha = 0.4 + Math.random() * 0.4;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;

    g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = TRACK_WIDTH + 14;
    g.strokeStyle = 'rgba(0,0,0,0.10)';
    strokePath(g, smooth, 5);

    g.lineWidth = TRACK_WIDTH;
    g.strokeStyle = palette.asphalt;
    strokePath(g, smooth, 0);

    g.lineWidth = TRACK_WIDTH - 18;
    g.strokeStyle = palette.asphaltLight;
    g.globalAlpha = 0.25;
    strokePath(g, smooth, 0);
    g.globalAlpha = 1;

    g.lineWidth = 4;
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.setLineDash([20, 28]);
    strokePath(g, smooth, 0);
    g.setLineDash([]);

    drawStartLine(g, track.start);

    // Collision mask
    const cw = Math.floor(WORLD_W / COLLISION_SCALE);
    const ch = Math.floor(WORLD_H / COLLISION_SCALE);
    const cc = document.createElement('canvas');
    cc.width = cw; cc.height = ch;
    const cg = cc.getContext('2d');
    cg.fillStyle = '#fff';
    cg.fillRect(0, 0, cw, ch);
    cg.lineCap = 'round'; cg.lineJoin = 'round';
    cg.lineWidth = TRACK_WIDTH / COLLISION_SCALE - 4;
    cg.strokeStyle = '#000';
    cg.beginPath();
    for (let i = 0; i <= smooth.length; i++) {
      const p = smooth[i % smooth.length];
      const x = p.x / COLLISION_SCALE, y = p.y / COLLISION_SCALE;
      if (i === 0) cg.moveTo(x, y); else cg.lineTo(x, y);
    }
    cg.closePath(); cg.stroke();
    const collisionData = cg.getImageData(0, 0, cw, ch).data;

    const built = { canvas: tc, collision: collisionData, w: cw, h: ch, smooth };
    trackCache[track.id] = built;
    return built;
  }

  function strokePath(g, smooth, offY) {
    g.beginPath();
    for (let i = 0; i <= smooth.length; i++) {
      const p = smooth[i % smooth.length];
      if (i === 0) g.moveTo(p.x, p.y + offY); else g.lineTo(p.x, p.y + offY);
    }
    g.closePath(); g.stroke();
  }

  function drawStartLine(g, start) {
    g.save();
    g.translate(start.x, (start.yMin + start.yMax) / 2);
    const h = start.yMax - start.yMin;
    const cellW = 8, cellH = 10, cols = 2;
    const rows = Math.ceil(h / cellH);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        g.fillStyle = (r + c) % 2 === 0 ? '#fff' : '#1d1d1f';
        g.fillRect(-cellW + c * cellW, -h/2 + r * cellH, cellW, cellH);
      }
    }
    g.restore();
  }

  function isOnTrack(x, y, built) {
    const px = Math.floor(x / COLLISION_SCALE);
    const py = Math.floor(y / COLLISION_SCALE);
    if (px < 0 || px >= built.w || py < 0 || py >= built.h) return false;
    const idx = (py * built.w + px) * 4;
    return built.collision[idx] < 80;
  }

  // ============================================================
  // CAR
  // ============================================================
  class Car {
    constructor(carDef, track) {
      this.def = carDef;
      this.physics = statsToPhysics(carDef.stats);
      this.track = track;
      this.reset();
    }

    reset() {
      const s = this.track.start;
      this.x = s.spawnX;
      this.y = s.spawnY;
      this.angle = s.spawnAngle;
      this.speed = 0;
      this._vx = 0;
      this._vy = 0;
      this.onTrack = true;
      this.length = 50;
      this.width = 26;
      this.skidIntensity = 0;
      this.driftAccumS = 0;
      this.boost = 0;
      this.boosting = 0;
    }

    update(dt, input, mods) {
      const off = !this.onTrack;

      // Boost activation
      if (input.boost && this.boosting <= 0 && this.boost >= 0.30) {
        this.boosting = 1.6;
        this.boost = Math.max(0, this.boost - 1.0);
        this.speed = Math.max(this.speed, this.physics.maxSpeed * 0.85);
        Apex.Audio.boost();
        Apex.Haptics.tap('medium');
        Apex.Achievements.unlock('boost');
      }
      if (this.boosting > 0) this.boosting = Math.max(0, this.boosting - dt);
      const boostMult = this.boosting > 0 ? 1.32 : 1;

      const offDragMult = mods?.offDragMult || 1;
      const maxFwd = this.physics.maxSpeed * boostMult * (off ? 0.42 : 1);
      const maxRev = this.physics.maxReverse * (off ? 0.45 : 1);
      const accelP = this.physics.acceleration * boostMult;

      // Throttle / brake
      let accel = 0;
      if (input.up)   accel += accelP;
      if (input.down) accel -= (this.speed > 5 ? this.physics.braking : accelP * 0.7);
      this.speed += accel * dt;

      if (accel === 0) {
        const sgn = Math.sign(this.speed);
        const f = this.physics.friction * dt;
        if (Math.abs(this.speed) <= f) this.speed = 0;
        else this.speed -= sgn * f;
      }
      if (off && this.speed !== 0) {
        const sgn = Math.sign(this.speed);
        const f = 240 * dt * offDragMult;
        if (Math.abs(this.speed) <= f) this.speed = 0;
        else this.speed -= sgn * f;
      }

      if (this.speed > maxFwd) this.speed = maxFwd;
      if (this.speed < -maxRev) this.speed = -maxRev;

      // Steering
      let turn = 0;
      if (input.left)  turn -= 1;
      if (input.right) turn += 1;
      const handbrake = input.brake;
      const turnEff = Math.min(1, Math.abs(this.speed) / 80);
      const dir = Math.sign(this.speed) || 1;
      this.angle += turn * this.physics.turnRate * turnEff * dir * dt;

      const gripBonus = mods?.gripBonus || 1;
      let drift = Math.min(1, this.physics.driftFactor * gripBonus);
      if (handbrake) drift = Math.min(drift, 0.78);
      const speedRatio = Math.min(1, Math.abs(this.speed) / 200);
      const slip = Math.abs(turn) * speedRatio;
      if (slip > 0.55) drift -= 0.05 * slip;

      const fwdX = Math.cos(this.angle), fwdY = Math.sin(this.angle);
      const targetVx = fwdX * this.speed;
      const targetVy = fwdY * this.speed;
      const blend = drift;
      this._vx = this._vx * (1 - blend) + targetVx * blend;
      this._vy = this._vy * (1 - blend) + targetVy * blend;
      const vmag = Math.hypot(this._vx, this._vy);
      const cap = Math.abs(this.speed) + 20;
      if (vmag > cap && vmag > 0) {
        this._vx *= cap / vmag;
        this._vy *= cap / vmag;
      }

      if (handbrake) this.speed *= Math.pow(0.4, dt);

      this.x += this._vx * dt;
      this.y += this._vy * dt;
      this.x = Math.max(20, Math.min(WORLD_W - 20, this.x));
      this.y = Math.max(20, Math.min(WORLD_H - 20, this.y));

      const wasOnTrack = this.onTrack;
      this.onTrack = isOnTrack(this.x, this.y, this.track.built);
      if (wasOnTrack && !this.onTrack && Math.abs(this.speed) > 80) {
        Apex.Audio.thud();
        Apex.Haptics.tap('heavy');
        if (mods?.shake) mods.shake(8);
      }

      // Skid intensity
      const lateralX = -fwdY, lateralY = fwdX;
      const lateralDot = this._vx * lateralX + this._vy * lateralY;
      this.skidIntensity = Math.min(1, Math.abs(lateralDot) / 180);

      // Drift achievement tracker
      if (this.skidIntensity > 0.45 && Math.abs(this.speed) > 80) {
        this.driftAccumS += dt;
        if (this.driftAccumS >= 3.0) Apex.Achievements.unlock('drifter');
      } else {
        this.driftAccumS = 0;
      }

      // Boost meter fill
      const boostFillMult = mods?.boostFill || 1;
      if (this.boosting <= 0 && Math.abs(this.speed) > 50 && !off) {
        let fill = 0.10;
        if (this.skidIntensity > 0.45) fill += 0.55;
        else if (Math.abs(this.speed) > this.physics.maxSpeed * 0.7) fill += 0.18;
        this.boost = Math.min(1, this.boost + fill * boostFillMult * dt);
      }

      this.emitEffects(dt, handbrake);
    }

    emitEffects(dt, handbrake) {
      const sp = Math.abs(this.speed);
      const cosA = Math.cos(this.angle), sinA = Math.sin(this.angle);

      const skidThresh = handbrake ? 0.05 : 0.32;
      if (sp > 60 && this.skidIntensity > skidThresh) {
        const intensity = this.skidIntensity;
        const rx = -this.length * 0.32;
        for (const ry of [-this.width * 0.42, this.width * 0.42]) {
          const wx = this.x + cosA * rx - sinA * ry;
          const wy = this.y + sinA * rx + cosA * ry;
          skidMarks.push({ x: wx, y: wy, a: this.angle, alpha: 0.5 * intensity });
        }
        if (skidMarks.length > 1500) skidMarks.splice(0, skidMarks.length - 1500);
      }

      if (!this.onTrack && sp > 60) {
        for (let i = 0; i < 2; i++) {
          particles.push({
            kind: 'dust',
            x: this.x + (Math.random() - 0.5) * this.length,
            y: this.y + (Math.random() - 0.5) * this.length,
            vx: (Math.random() - 0.5) * 60,
            vy: (Math.random() - 0.5) * 60,
            life: 0.5 + Math.random() * 0.4,
            size: 3 + Math.random() * 4,
          });
        }
      }

      if (this.boosting > 0) {
        const rearX = this.x - cosA * this.length * 0.45;
        const rearY = this.y - sinA * this.length * 0.45;
        for (let i = 0; i < 3; i++) {
          particles.push({
            kind: 'boost',
            x: rearX + (Math.random() - 0.5) * 14,
            y: rearY + (Math.random() - 0.5) * 14,
            vx: -cosA * 80 + (Math.random() - 0.5) * 40,
            vy: -sinA * 80 + (Math.random() - 0.5) * 40,
            life: 0.4 + Math.random() * 0.3,
            size: 4 + Math.random() * 4,
          });
        }
      }
    }

    draw(g) {
      g.save();
      g.translate(this.x, this.y);

      // Shadow
      g.save();
      g.translate(3, 4);
      g.rotate(this.angle);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      this.bodyPath(g);
      g.fill();
      g.restore();

      g.rotate(this.angle);
      const grad = g.createLinearGradient(0, -this.width/2, 0, this.width/2);
      grad.addColorStop(0, this.def.color);
      grad.addColorStop(1, this.def.colorDark);
      g.fillStyle = grad;
      this.bodyPath(g);
      g.fill();

      if (this.boosting > 0) {
        g.strokeStyle = 'rgba(255, 149, 0, 0.85)';
        g.lineWidth = 2.4;
        this.bodyPath(g);
        g.stroke();
      } else {
        g.strokeStyle = 'rgba(0,0,0,0.18)';
        g.lineWidth = 1.5;
        this.bodyPath(g);
        g.stroke();
      }

      g.fillStyle = '#1d1d1f';
      this.roundRect(g, -3, -this.width/2 + 4, 12, this.width - 8, 2);
      g.fill();
      g.fillStyle = '#fff5d6';
      g.fillRect(this.length/2 - 4, -this.width/2 + 4, 2, 4);
      g.fillRect(this.length/2 - 4, this.width/2 - 8, 2, 4);
      g.fillStyle = '#8b1e15';
      g.fillRect(-this.length/2 + 2, -this.width/2 + 4, 2, 4);
      g.fillRect(-this.length/2 + 2, this.width/2 - 8, 2, 4);

      if (this.boosting > 0) {
        const flicker = 0.85 + Math.sin(performance.now() * 0.04) * 0.15;
        g.beginPath();
        g.moveTo(-this.length/2, -this.width/2 + 6);
        g.lineTo(-this.length/2 - 12 * flicker, 0);
        g.lineTo(-this.length/2, this.width/2 - 6);
        g.closePath();
        const fg = g.createLinearGradient(-this.length/2, 0, -this.length/2 - 18, 0);
        fg.addColorStop(0, 'rgba(255, 200, 0, 0.95)');
        fg.addColorStop(0.5, 'rgba(255, 100, 30, 0.8)');
        fg.addColorStop(1, 'rgba(255, 60, 0, 0)');
        g.fillStyle = fg;
        g.fill();
      }
      g.restore();
    }

    bodyPath(g) {
      this.roundRect(g, -this.length/2, -this.width/2, this.length, this.width, 5);
    }

    roundRect(g, x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y);
      g.lineTo(x + w - r, y);
      g.quadraticCurveTo(x + w, y, x + w, y + r);
      g.lineTo(x + w, y + h - r);
      g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      g.lineTo(x + r, y + h);
      g.quadraticCurveTo(x, y + h, x, y + h - r);
      g.lineTo(x, y + r);
      g.quadraticCurveTo(x, y, x + r, y);
      g.closePath();
    }
  }

  // ============================================================
  // GHOST CAR (rendering)
  // ============================================================
  function drawGhost(g, sample, carDef) {
    if (!sample) return;
    g.save();
    g.translate(sample.x, sample.y);
    g.rotate(sample.a);
    g.globalAlpha = 0.45;
    const w = 26, l = 50;
    // Body
    g.fillStyle = carDef.color;
    roundRectStatic(g, -l/2, -w/2, l, w, 5);
    g.fill();
    // Outline (dashed)
    g.globalAlpha = 0.7;
    g.setLineDash([4, 4]);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.2;
    roundRectStatic(g, -l/2, -w/2, l, w, 5);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
    g.restore();
  }

  function roundRectStatic(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  // ============================================================
  // STATE
  // ============================================================
  let canvas, ctx;
  let car;
  let activeTrack = null;        // active track def + .built
  let scale = 1;
  let camera = { x: 0, y: 0, shake: 0 };
  let lastT = 0;
  let gameState = 'menu';
  let lap = 0;
  let halfwayHit = false;
  let raceStartTime = 0;
  let lapStartTime = 0;
  let bestLap = null;
  let lapTimes = [];
  let canControl = false;
  const skidMarks = [];
  const particles = [];
  const input = { up: false, down: false, left: false, right: false, brake: false, boost: false };
  let raceLapsTarget = 3;
  let topKmhThisRace = 0;
  let raceDistanceM = 0;
  let raceDriftS = 0;
  let raceBoostUseS = 0;
  let lastBoostingState = 0;

  // Ghost
  let ghostRecording = [];
  let lastGhostSampleT = -1;
  let lapStartIdx = 0;
  let ghostPlayback = null;       // array for current track+car
  let ghostPlaybackIdx = 0;
  let ghostBestLap = null;
  let ghostStartTime = 0;          // performance.now() when ghost playback started

  // ============================================================
  // INPUT
  // ============================================================
  function setupInput() {
    const keymap = {
      'ArrowUp': 'up', 'w': 'up', 'W': 'up', 'z': 'up', 'Z': 'up',
      'ArrowDown': 'down', 's': 'down', 'S': 'down',
      'ArrowLeft': 'left', 'a': 'left', 'A': 'left', 'q': 'left', 'Q': 'left',
      'ArrowRight': 'right', 'd': 'right', 'D': 'right',
      ' ': 'brake', 'Spacebar': 'brake',
      'x': 'boost', 'X': 'boost',
      'Shift': 'boost',
    };
    window.addEventListener('keydown', (e) => {
      if (keymap[e.key]) {
        input[keymap[e.key]] = true;
        if (gameState !== 'menu') e.preventDefault();
      }
      if ((e.key === 'r' || e.key === 'R') && (gameState === 'finished' || gameState === 'race')) {
        Apex.Game.startRace();
      }
      if (e.key === 'Escape' && (gameState === 'race' || gameState === 'finished')) {
        Apex.Game.exitToMenu();
      }
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      if (keymap[e.key]) { input[keymap[e.key]] = false; if (gameState !== 'menu') e.preventDefault(); }
    }, { passive: false });

    document.querySelectorAll('.touch-btn').forEach(btn => {
      const k = btn.dataset.key;
      const action = {
        'ArrowUp': 'up', 'ArrowDown': 'down', 'ArrowLeft': 'left', 'ArrowRight': 'right', 'x': 'boost',
      }[k];
      const press = (e) => { e.preventDefault(); input[action] = true; btn.classList.add('active'); };
      const release = (e) => { e.preventDefault(); input[action] = false; btn.classList.remove('active'); };
      btn.addEventListener('touchstart', press, { passive: false });
      btn.addEventListener('touchend', release);
      btn.addEventListener('touchcancel', release);
      btn.addEventListener('mousedown', press);
      btn.addEventListener('mouseup', release);
      btn.addEventListener('mouseleave', release);
    });
  }

  function isTouchDevice() {
    return window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  }

  // ============================================================
  // RESIZE / CAMERA
  // ============================================================
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const targetMin = 540;
    const minDim = Math.min(viewW, viewH);
    scale = minDim / targetMin;
    scale = Math.min(scale, 1.5);
    scale = Math.max(scale, 0.45);
  }

  function shakeCamera(amount) { camera.shake = Math.max(camera.shake, amount); }

  function updateCamera(dt) {
    const lead = 80 * Math.min(1, Math.abs(car.speed) / 200);
    const tx = car.x + Math.cos(car.angle) * lead;
    const ty = car.y + Math.sin(car.angle) * lead;
    if (camera.x === 0 && camera.y === 0) { camera.x = tx; camera.y = ty; }
    const k = 1 - Math.pow(0.001, dt);
    camera.x += (tx - camera.x) * k;
    camera.y += (ty - camera.y) * k;
    camera.shake *= Math.pow(0.001, dt);
    if (camera.shake < 0.05) camera.shake = 0;
  }

  // ============================================================
  // RENDER
  // ============================================================
  function render() {
    const w = window.innerWidth, h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    const sx = (Math.random() - 0.5) * camera.shake;
    const sy = (Math.random() - 0.5) * camera.shake;

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(scale, scale);
    ctx.translate(-camera.x, -camera.y);

    if (activeTrack) ctx.drawImage(activeTrack.built.canvas, 0, 0);

    drawSkidMarks(ctx);
    drawParticles(ctx);

    // Ghost rendered behind player car — replays its best lap each lap
    if (gameState === 'race' && ghostPlayback && Apex.Settings.ghost) {
      const ghostT = (performance.now() - lapStartTime) / 1000;
      const sample = sampleGhost(ghostPlayback, ghostT);
      if (sample) drawGhost(ctx, sample, car.def);
    }

    if (car) car.draw(ctx);

    ctx.restore();

    // Vignette
    const grad = ctx.createRadialGradient(w/2, h/2, Math.min(w,h)*0.4, w/2, h/2, Math.max(w,h)*0.7);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  function drawSkidMarks(g) {
    if (skidMarks.length === 0) return;
    g.lineCap = 'round';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(20,20,22,0.42)';
    g.beginPath();
    for (let i = 0; i < skidMarks.length; i++) {
      const s = skidMarks[i];
      const cx = Math.cos(s.a) * 5;
      const cy = Math.sin(s.a) * 5;
      g.moveTo(s.x - cx, s.y - cy);
      g.lineTo(s.x + cx, s.y + cy);
    }
    g.stroke();
  }

  function drawParticles(g) {
    for (const p of particles) {
      const a = Math.max(0, Math.min(1, p.life * 1.5));
      if (p.kind === 'boost') {
        const t = 1 - p.life / 0.7;
        const c = t < 0.5
          ? `rgba(255, 220, 80, ${a * 0.8})`
          : `rgba(255, 110, 30, ${a * 0.6})`;
        g.fillStyle = c;
      } else {
        g.fillStyle = `rgba(168,212,173,${a * 0.85})`;
      }
      g.beginPath();
      g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      g.fill();
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92; p.vy *= 0.92;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  // ============================================================
  // GHOST RECORDING / PLAYBACK
  // ============================================================
  function recordGhost(t) {
    if (lastGhostSampleT < 0 || t - lastGhostSampleT >= GHOST_INTERVAL) {
      ghostRecording.push({ t, x: car.x, y: car.y, a: car.angle });
      lastGhostSampleT = t;
    }
  }

  function sampleGhost(arr, t) {
    if (!arr || arr.length === 0) return null;
    if (t <= arr[0].t) return arr[0];
    if (t >= arr[arr.length - 1].t) return arr[arr.length - 1];
    // Binary search
    let lo = 0, hi = arr.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].t <= t) lo = mid; else hi = mid;
    }
    const a = arr[lo], b = arr[hi];
    const dt = b.t - a.t;
    if (dt <= 0) return a;
    const f = (t - a.t) / dt;
    // Angle lerp with wrap-around
    let da = b.a - a.a;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      a: a.a + da * f,
    };
  }

  function ghostKey(trackId, carId) {
    return `${trackId}__${carId}`;
  }

  function loadGhost(trackId, carId) {
    const all = Apex.Storage.get(Apex.Storage.KEYS.ghost, {});
    const key = ghostKey(trackId, carId);
    return all[key] ? all[key] : null; // { samples, lapTime }
  }

  function saveGhost(trackId, carId, samples, lapTime) {
    const all = Apex.Storage.get(Apex.Storage.KEYS.ghost, {});
    all[ghostKey(trackId, carId)] = { samples, lapTime };
    Apex.Storage.set(Apex.Storage.KEYS.ghost, all);
  }

  // ============================================================
  // LAP DETECTION
  // ============================================================
  function checkLap(prevX) {
    const t = activeTrack;
    if (!t) return;
    const start = t.start;

    const dx = car.x - t.halfway.x, dy = car.y - t.halfway.y;
    if (dx*dx + dy*dy < t.halfway.r * t.halfway.r) halfwayHit = true;

    const crossed = prevX < start.x && car.x >= start.x
                    && car.y >= start.yMin && car.y <= start.yMax;
    if (crossed && halfwayHit) {
      const now = performance.now();
      const lapT = (now - lapStartTime) / 1000;
      lapTimes.push(lapT);
      const isNewBest = bestLap === null || lapT < bestLap;
      if (isNewBest) {
        bestLap = lapT;
        // Save lap-best ghost samples (already lap-relative — copy them)
        const lapSlice = ghostRecording.slice(lapStartIdx).map(s => ({
          t: s.t, x: s.x, y: s.y, a: s.a,
        }));
        // Compare to existing record
        const prev = loadGhost(t.id, car.def.id);
        if (!prev || lapT < prev.lapTime) {
          saveGhost(t.id, car.def.id, lapSlice, lapT);
          // Update live ghost so subsequent laps race against the new best
          ghostPlayback = lapSlice;
          ghostBestLap = lapT;
        }
      }
      lap++;
      lapStartIdx = ghostRecording.length;
      lastGhostSampleT = -1;
      halfwayHit = false;
      lapStartTime = now;

      Apex.Audio.chime();
      Apex.Haptics.tap('double');
      Apex.Stats.laps += 1;
      Apex.Achievements.unlock('first_lap');
      if (lapT < 60) Apex.Achievements.unlock('sub60');

      if (lap >= raceLapsTarget) {
        finishRace();
      }
    }
  }

  // ============================================================
  // GAME FLOW
  // ============================================================
  function startCountdown() {
    gameState = 'countdown';
    const el = document.getElementById('countdown');
    const txt = document.getElementById('countdown-text');
    el.removeAttribute('hidden');
    let n = 3;
    txt.textContent = n;
    txt.style.animation = 'none';
    void txt.offsetWidth;
    txt.style.animation = '';
    Apex.Audio.beep();
    Apex.Haptics.tap('light');

    const tick = () => {
      n--;
      if (n > 0) {
        txt.textContent = n;
        txt.style.animation = 'none'; void txt.offsetWidth; txt.style.animation = '';
        Apex.Audio.beep();
        Apex.Haptics.tap('light');
        setTimeout(tick, 900);
      } else {
        txt.textContent = 'GO';
        txt.style.animation = 'none'; void txt.offsetWidth; txt.style.animation = '';
        Apex.Audio.go();
        Apex.Haptics.tap('heavy');
        setTimeout(() => {
          el.setAttribute('hidden', '');
          gameState = 'race';
          canControl = true;
          raceStartTime = performance.now();
          lapStartTime = raceStartTime;
          ghostStartTime = raceStartTime;
        }, 800);
      }
    };
    setTimeout(tick, 900);
  }

  function finishRace() {
    gameState = 'finished';
    canControl = false;

    // Update career stats
    const totalT = lapTimes.reduce((a, b) => a + b, 0);
    Apex.Stats.races += 1;
    Apex.Stats.totalTimeS += totalT;
    Apex.Stats.driftTimeS += raceDriftS;
    Apex.Stats.distanceM += raceDistanceM;
    Apex.Stats.boostUsedS += raceBoostUseS;
    if (topKmhThisRace > Apex.Stats.topKmh) Apex.Stats.topKmh = topKmhThisRace;
    Apex.saveStats();

    // Records
    const trackId = activeTrack.id;
    const prevRec = Apex.Records[trackId] || {};
    const prevBest = prevRec.bestLap || Infinity;
    const isRecord = bestLap && bestLap < prevBest;
    Apex.Records[trackId] = {
      bestLap: Math.min(bestLap || Infinity, prevRec.bestLap || Infinity),
      bestTotal: Math.min(totalT, prevRec.bestTotal || Infinity),
    };
    Apex.saveRecords();

    // Achievements
    Apex.Achievements.unlock('finish');
    if (Apex.Settings.difficulty === 'pro') Apex.Achievements.unlock('pro');
    if (topKmhThisRace >= 200) Apex.Achievements.unlock('speed');
    const allTracks = Apex.Game.tracks.every(t => Apex.Records[t.id]?.bestLap);
    if (allTracks) Apex.Achievements.unlock('all_tracks');

    // Build finish UI
    const subtitle = `${activeTrack.name} • ${car.def.name} • ${raceLapsTarget} tours`;
    document.getElementById('finish-subtitle').textContent = subtitle;
    document.getElementById('finish-eyebrow').textContent = isRecord ? 'Nouveau record' : 'Course terminée';
    document.getElementById('finish-total').textContent = Apex.fmt.time(totalT);
    document.getElementById('finish-best').textContent = Apex.fmt.time(bestLap);
    const bestCard = document.getElementById('finish-best-card');
    const recordBadge = document.getElementById('finish-record-badge');
    if (isRecord) {
      bestCard.classList.add('is-record');
      recordBadge.removeAttribute('hidden');
    } else {
      bestCard.classList.remove('is-record');
      recordBadge.setAttribute('hidden', '');
    }

    const list = document.getElementById('finish-laps');
    list.innerHTML = '';
    lapTimes.forEach((t, i) => {
      const row = document.createElement('div');
      row.className = 'lap-row' + (t === bestLap ? ' best' : '');
      row.innerHTML = `<span class="lap-num">Tour ${i+1}</span><span class="lap-time">${Apex.fmt.time(t)}</span>`;
      list.appendChild(row);
    });

    document.getElementById('hud').setAttribute('hidden', '');
    document.getElementById('touch-controls').setAttribute('hidden', '');
    Apex.Audio.silenceEngine();
    Apex.Audio.setTire(0);

    setTimeout(() => {
      document.getElementById('finish').removeAttribute('hidden');
    }, 500);

    Apex.Haptics.tap('success');
  }

  // ============================================================
  // PUBLIC GAME API
  // ============================================================
  Apex.Game = {
    tracks: TRACKS,
    cars: CARS,
    selectedTrackId: Apex.Storage.get(Apex.Storage.KEYS.selectedTrack, 'cape'),
    selectedCarId: Apex.Storage.get(Apex.Storage.KEYS.selectedCar, 'apex1'),

    selectTrack(id) {
      this.selectedTrackId = id;
      Apex.Storage.set(Apex.Storage.KEYS.selectedTrack, id);
    },
    selectCar(id) {
      this.selectedCarId = id;
      Apex.Storage.set(Apex.Storage.KEYS.selectedCar, id);
    },

    startRace() {
      const trackDef = TRACKS.find(t => t.id === this.selectedTrackId) || TRACKS[0];
      // Verify track unlocked
      if (trackDef.unlockAfter) {
        const prereq = Apex.Records[trackDef.unlockAfter];
        if (!prereq || !prereq.bestLap) {
          this.selectedTrackId = 'cape';
          Apex.Storage.set(Apex.Storage.KEYS.selectedTrack, 'cape');
          return this.startRace();
        }
      }
      const carDef = CARS.find(c => c.id === this.selectedCarId) || CARS[0];

      const built = buildTrack(trackDef);
      activeTrack = Object.assign({}, trackDef, { built });

      car = new Car(carDef, activeTrack);
      camera.x = car.x; camera.y = car.y; camera.shake = 0;

      skidMarks.length = 0;
      particles.length = 0;
      lap = 0;
      halfwayHit = false;
      lapTimes = [];
      bestLap = null;
      canControl = false;
      raceLapsTarget = Apex.Settings.laps || 3;
      topKmhThisRace = 0;
      raceDistanceM = 0;
      raceDriftS = 0;
      raceBoostUseS = 0;

      // Ghost reset
      ghostRecording = [];
      lastGhostSampleT = -1;
      lapStartIdx = 0;
      const ghostData = Apex.Settings.ghost ? loadGhost(activeTrack.id, carDef.id) : null;
      ghostPlayback = ghostData ? ghostData.samples : null;
      ghostBestLap = ghostData ? ghostData.lapTime : null;

      // Hide menus, show HUD
      document.getElementById('menu').setAttribute('hidden', '');
      document.getElementById('finish').setAttribute('hidden', '');
      document.getElementById('hud').removeAttribute('hidden');
      if (isTouchDevice()) {
        document.getElementById('touch-controls').removeAttribute('hidden');
      }

      // Update HUD bits
      document.getElementById('hud-total-laps').textContent = raceLapsTarget;
      document.getElementById('hud-best').textContent = ghostBestLap
        ? Apex.fmt.time(ghostBestLap)
        : (Apex.Records[activeTrack.id]?.bestLap ? Apex.fmt.time(Apex.Records[activeTrack.id].bestLap) : '—');

      Apex.Audio.resume();
      startCountdown();
    },

    exitToMenu() {
      gameState = 'menu';
      canControl = false;
      activeTrack = null;
      Apex.Audio.silenceEngine();
      Apex.Audio.setTire(0);
      Apex.UI.showMenu();
    },
  };

  // ============================================================
  // MAIN LOOP
  // ============================================================
  function loop(t) {
    if (!lastT) lastT = t;
    let dt = (t - lastT) / 1000;
    lastT = t;
    if (dt > 1/20) dt = 1/20;

    if ((gameState === 'race' || gameState === 'countdown' || gameState === 'finished') && car && activeTrack) {
      const prevX = car.x;
      const activeInput = canControl ? input : { up:false,down:false,left:false,right:false,brake:false,boost:false };
      const mods = difficultyMod(Apex.Settings.difficulty);
      mods.shake = shakeCamera;
      const wasBoosting = car.boosting > 0;
      car.update(dt, activeInput, mods);
      const isBoosting = car.boosting > 0;
      if (isBoosting) raceBoostUseS += dt;

      updateCamera(dt);
      updateParticles(dt);

      if (gameState === 'race') {
        // Lap detection
        checkLap(prevX);
        // Ghost recording: time is relative to current lap start
        recordGhost((performance.now() - lapStartTime) / 1000);
        // Stats — distance from actual velocity
        const dPx = Math.hypot(car._vx, car._vy) * dt;
        raceDistanceM += dPx / PX_PER_METER;
        if (car.skidIntensity > 0.45 && Math.abs(car.speed) > 80) raceDriftS += dt;
        const kmh = Math.abs(car.speed) * 0.5;
        if (kmh > topKmhThisRace) topKmhThisRace = kmh;
      }

      updateAudio();
      updateHUD();
    } else {
      // Menu/idle: keep audio quiet
      Apex.Audio.silenceEngine();
      Apex.Audio.setTire(0);
    }

    render();
    requestAnimationFrame(loop);
  }

  function updateAudio() {
    if (!car) return;
    const speed01 = Math.min(1, Math.abs(car.speed) / car.physics.maxSpeed);
    Apex.Audio.setEngine(speed01, input.up && canControl);
    Apex.Audio.setTire(car.skidIntensity > 0.4 && Math.abs(car.speed) > 80 ? car.skidIntensity : 0);
  }

  function updateHUD() {
    if (!car || !activeTrack) return;
    document.getElementById('hud-lap').textContent = Math.min(lap + 1, raceLapsTarget);
    const elapsed = gameState === 'race' ? (performance.now() - lapStartTime) / 1000 : 0;
    document.getElementById('hud-time').textContent = Apex.fmt.time(elapsed);

    // Best label: this race's best if set, else the all-time record
    const allTimeBest = Apex.Records[activeTrack.id]?.bestLap || null;
    const displayBest = bestLap || allTimeBest;
    document.getElementById('hud-best').textContent = displayBest ? Apex.fmt.time(displayBest) : '—';

    const kmh = Math.round(Math.abs(car.speed) * 0.5);
    document.getElementById('hud-speed').textContent = kmh;

    // Boost meter
    const fill = document.getElementById('boost-fill');
    const card = document.getElementById('boost-card');
    const pct = Math.round(car.boost * 100);
    fill.style.width = pct + '%';
    document.getElementById('boost-pct').textContent = pct + '%';
    card.classList.toggle('full', car.boost >= 0.30 && car.boosting <= 0);
    card.classList.toggle('active', car.boosting > 0);

    // Touch boost button highlight
    const touchBoost = document.getElementById('touch-boost');
    if (touchBoost) {
      const ready = car.boost >= 0.30 && car.boosting <= 0;
      touchBoost.disabled = !ready;
      touchBoost.classList.toggle('ready', ready);
    }
  }

  // ============================================================
  // INIT
  // ============================================================
  function init() {
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    setupInput();

    Apex.UI.init();
    Apex.UI.showMenu();
    // Build first track preview canvas as the live menu background
    activeTrack = Object.assign({}, TRACKS[0], { built: buildTrack(TRACKS[0]) });
    car = new Car(CARS[0], activeTrack);
    camera.x = car.x; camera.y = car.y;

    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
