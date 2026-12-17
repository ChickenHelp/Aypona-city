/* ============================================================
   Dragster — Static configuration data
   ============================================================ */

window.DATA = (() => {

  // ---------- Cars ----------
  const CARS = [
    {
      id: 'circuit',
      name: 'CIRCUIT 01',
      tag: 'Équilibrée',
      desc: 'Le standard du paddock. Fiable, prévisible, redoutable entre des mains expérimentées.',
      stats: {
        topSpeed: 0.85,    // visual bar 0-1
        accel: 0.75,
        forgive: 0.65,     // wider shift window
      },
      // Physics modifiers
      mods: {
        rpmRateMul: 1.00,
        topSpeedMul: 1.00,
        shiftZoneMul: 1.00,  // 1.0 = standard window
        gripBase: 0.78,      // base traction without burnout
      },
      colors: {
        bodyTop: '#f5f5f7',
        bodyBot: '#a1a1a6',
        accent: '#0a84ff',
      },
    },
    {
      id: 'vapor',
      name: 'VAPOR X',
      tag: 'Haut régime',
      desc: 'Vitesse de pointe de feu mais fenêtre de passage exigeante. Pour les vrais.',
      stats: {
        topSpeed: 1.00,
        accel: 0.65,
        forgive: 0.40,
      },
      mods: {
        rpmRateMul: 0.92,
        topSpeedMul: 1.10,
        shiftZoneMul: 0.65,  // narrower zone
        gripBase: 0.70,
      },
      colors: {
        bodyTop: '#1d1d1f',
        bodyBot: '#48484a',
        accent: '#ff453a',
      },
    },
    {
      id: 'torque',
      name: 'TORQUE 9',
      tag: 'Couple roi',
      desc: 'Accélération brutale et zone de shift large. Plafonne plus bas mais part comme une fusée.',
      stats: {
        topSpeed: 0.65,
        accel: 1.00,
        forgive: 1.00,
      },
      mods: {
        rpmRateMul: 1.18,
        topSpeedMul: 0.92,
        shiftZoneMul: 1.35,  // wider zone
        gripBase: 0.85,
      },
      colors: {
        bodyTop: '#ff9f0a',
        bodyBot: '#c97108',
        accent: '#1d1d1f',
      },
    },
  ];

  // ---------- Difficulty levels ----------
  const DIFFICULTIES = [
    {
      id: 'rookie',
      name: 'Rookie',
      desc: 'IA débutante. Bonne pour apprendre.',
      ai: { skill: 0.55, perfect: 0.10, launchMin: 250, launchMax: 480, speedMul: 0.92 },
    },
    {
      id: 'pro',
      name: 'Pro',
      desc: 'IA expérimentée. Concours équilibré.',
      ai: { skill: 0.78, perfect: 0.32, launchMin: 160, launchMax: 320, speedMul: 1.00 },
    },
    {
      id: 'legend',
      name: 'Légende',
      desc: 'IA quasi-parfaite. Inflexible.',
      ai: { skill: 0.95, perfect: 0.65, launchMin: 100, launchMax: 200, speedMul: 1.06 },
    },
  ];

  // ---------- Championship rounds ----------
  // Each round has its own opponent name & difficulty bias
  const CHAMPIONSHIP = [
    { round: 1, name: 'Étape 1 — Brienne',  opponent: 'P. Marchand',  diffOverride: { skill: 0.45, perfect: 0.05, launchMin: 320, launchMax: 520, speedMul: 0.88 } },
    { round: 2, name: 'Étape 2 — Évian',     opponent: 'M. Lefranc',   diffOverride: { skill: 0.65, perfect: 0.15, launchMin: 240, launchMax: 420, speedMul: 0.95 } },
    { round: 3, name: 'Étape 3 — La Châtre', opponent: 'D. Vasseur',   diffOverride: { skill: 0.78, perfect: 0.32, launchMin: 180, launchMax: 340, speedMul: 1.00 } },
    { round: 4, name: 'Étape 4 — Lurcy',     opponent: 'A. Bertelli',  diffOverride: { skill: 0.88, perfect: 0.50, launchMin: 140, launchMax: 260, speedMul: 1.04 } },
    { round: 5, name: 'Finale — Reims-Gueux', opponent: 'V. Castagner', diffOverride: { skill: 0.96, perfect: 0.70, launchMin: 100, launchMax: 200, speedMul: 1.08 } },
  ];

  // ---------- Achievements ----------
  const ACHIEVEMENTS = [
    { id: 'first_run',      name: 'Premier passage',     desc: 'Termine ta toute première course.',                  icon: '🏁' },
    { id: 'sub_seven',      name: 'Sub-7',               desc: 'Boucle le quart de mile sous les 7 secondes.',       icon: '⚡' },
    { id: 'all_perfect',    name: 'Cinq sur cinq',       desc: 'Réussis 5 passages PARFAITS dans la même course.',   icon: '💎' },
    { id: 'fast_react',     name: 'Réflexes',            desc: 'Réagis au feu en moins de 0,150 s.',                 icon: '🟢' },
    { id: 'trap_king',      name: 'Roi du trap',         desc: 'Dépasse les 360 km/h en vitesse de pointe.',         icon: '🔥' },
    { id: 'champion',       name: 'Champion',            desc: 'Remporte le championnat El Talon.',                  icon: '🏆' },
    { id: 'beat_legend',    name: 'Imbattable',          desc: 'Bats l\'IA en difficulté Légende.',                  icon: '👑' },
    { id: 'collector',      name: 'Collectionneur',      desc: 'Pilote au moins une course avec chacune des 3 voitures.', icon: '🔑' },
  ];

  // ---------- Default game settings ----------
  const DEFAULTS = {
    sound: true,
    units: 'metric',  // metric | imperial
    selectedCar: 'circuit',
    selectedDifficulty: 'pro',
  };

  return {
    CARS, DIFFICULTIES, CHAMPIONSHIP, ACHIEVEMENTS, DEFAULTS,
    car: (id) => CARS.find(c => c.id === id) || CARS[0],
    diff: (id) => DIFFICULTIES.find(d => d.id === id) || DIFFICULTIES[1],
  };
})();
