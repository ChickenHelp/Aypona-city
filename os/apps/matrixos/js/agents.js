/* ============================================================
   agents.js — autonomous agents roster + deployment
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  const roster = MX.$('#agents-roster');
  const targetIn = MX.$('#agent-target');
  const missionIn = MX.$('#agent-mission');
  const deployBtn = MX.$('#deploy-btn');

  if (!roster) return;

  const AGENT_SURNAMES = [
    'SMITH', 'BROWN', 'JONES', 'THOMPSON', 'JACKSON',
    'WILSON', 'JOHNSON', 'WHITE', 'MILLER', 'DAVIS',
  ];

  const STATUSES = ['idle', 'active', 'engaged', 'done'];

  const agents = [
    { name: 'SMITH-α',     mission: 'SURVEIL · ZION-PERIM',   status: 'active'  },
    { name: 'BROWN-β',     mission: 'INTERCEPT · SEC-4.07',   status: 'engaged' },
    { name: 'JONES-γ',     mission: 'STANDBY · POOL-3',       status: 'idle'    },
    { name: 'THOMPSON-δ',  mission: 'PURGE · CACHE-0xA1',     status: 'done'    },
  ];

  function render() {
    roster.innerHTML = '';
    for (const a of agents) {
      const avatar = a.name.split('-')[1] || '?';
      const card = MX.el('div', { class: 'agent-card' },
        MX.el('div', { class: 'agent-avatar' }, avatar),
        MX.el('div', { class: 'agent-meta' },
          MX.el('div', { class: 'agent-name' }, a.name),
          MX.el('div', { class: 'agent-mission' }, a.mission),
        ),
        MX.el('div', { class: `agent-status agent-status--${a.status}` }, a.status.toUpperCase()),
      );
      roster.appendChild(card);
    }
  }
  render();

  /* random status cycling for visual life */
  setInterval(() => {
    if (agents.length === 0) return;
    const idx = MX.randInt(0, agents.length - 1);
    const cur = agents[idx].status;
    const next = MX.pick(STATUSES.filter(s => s !== cur));
    agents[idx].status = next;
    render();
  }, 3500);

  /* ---------- deploy handler (UI) ---------- */
  function deploy() {
    const target = (targetIn.value || '').trim() || `zion.${MX.sector()}`;
    const mission = (missionIn.value || 'surveil').toUpperCase();
    deployProgrammatic({ target, mission, animate: true });
  }

  /* ---------- programmatic deploy (callable from AI tool) ---------- */
  function deployProgrammatic({ target, mission, animate = false } = {}) {
    target = String(target || `zion.${MX.sector()}`).slice(0, 80);
    mission = String(mission || 'SURVEIL').toUpperCase();
    if (!['SURVEIL', 'NEUTRALIZE', 'ASSIMILATE', 'PURGE', 'REWRITE'].includes(mission)) {
      mission = 'SURVEIL';
    }

    const surname = MX.pick(AGENT_SURNAMES);
    const greek = MX.pick(['α','β','γ','δ','ε','ζ','η','θ','κ','λ','μ','ν','ξ','π','ρ','σ','τ','φ','χ','ψ','ω']);
    const codename = `${surname}-${greek}`;
    const eta_s = +(1.2 + Math.random() * 4.5).toFixed(1);

    agents.unshift({
      name: codename,
      mission: `${mission} · ${target}`,
      status: 'active',
    });
    while (agents.length > 8) agents.pop();
    render();

    MX.terminal?.push({ tag: 'warn', tagText: 'DPLY', msg: `dispatching agent ${codename} → ${target}` });

    setTimeout(() => {
      MX.terminal?.push({
        tag: 'err', tagText: 'AGT',
        msg: `${codename} reached target · ${mission} in progress`,
      });
      const a = agents.find((x) => x.name === codename);
      if (a) { a.status = 'engaged'; render(); }
    }, Math.min(800, eta_s * 200));

    setTimeout(() => {
      const success = MX.chance(0.85);
      if (success) {
        MX.terminal?.push({
          tag: 'ok', tagText: 'OK',
          msg: `target ${target} · ${
            mission === 'PURGE' ? 'WIPED' :
            mission === 'NEUTRALIZE' ? 'NEUTRALIZED' :
            mission === 'ASSIMILATE' ? 'ASSIMILATED' :
            mission === 'REWRITE' ? 'REWRITTEN' : 'CONFIRMED'
          } by ${codename}`,
        });
        const a = agents.find((x) => x.name === codename);
        if (a) { a.status = 'done'; render(); }
      } else {
        MX.terminal?.push({
          tag: 'err', tagText: 'FAIL',
          msg: `${codename} reports REBEL countermeasures · target ${target} escaped`,
        });
        MX.dashboard?.bumpAnomaly(0.35);
        const a = agents.find((x) => x.name === codename);
        if (a) { a.status = 'active'; render(); }
      }
    }, eta_s * 500);

    if (animate && deployBtn) {
      deployBtn.animate(
        [
          { boxShadow: '0 0 0 0 rgba(0,255,65,0.6)' },
          { boxShadow: '0 0 24px 6px rgba(0,255,65,0.4)' },
          { boxShadow: '0 0 0 0 rgba(0,255,65,0)' },
        ],
        { duration: 600, easing: 'ease-out' }
      );
    }

    return {
      status: 'deployed',
      agent_id: codename,
      target,
      mission,
      eta_s,
    };
  }

  deployBtn?.addEventListener('click', deploy);

  // Expose for AI tool calls
  MX.agents = { deployProgrammatic };
})();
