/* ============================================================
   tools.js — client-side handlers for AI function calls
   The edge function declares schemas; this module executes them.
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;

  /* ──────────────── handlers ──────────────── */
  const HANDLERS = {
    /**
     * deploy_agent({ target, mission })
     * Dispatches an Agent through agents.js, returns deployment record.
     */
    deploy_agent: async ({ target, mission }) => {
      target = String(target || 'unknown').slice(0, 80);
      mission = String(mission || 'SURVEIL').toUpperCase();
      if (!['SURVEIL', 'NEUTRALIZE', 'ASSIMILATE', 'PURGE', 'REWRITE'].includes(mission)) {
        mission = 'SURVEIL';
      }
      const result = MX.agents?.deployProgrammatic?.({ target, mission })
        || { status: 'no-op', reason: 'agents module unavailable' };
      MX.audio?.beep('deploy');
      return result;
    },

    /**
     * spawn_anomaly({ severity, message })
     * Pushes an entry into the Anomaly Feed widget.
     */
    spawn_anomaly: async ({ severity, message }) => {
      severity = String(severity || 'low').toLowerCase();
      if (!['low', 'medium', 'high', 'critical'].includes(severity)) severity = 'low';
      message = String(message || '').slice(0, 100);
      if (!message) return { status: 'noop', reason: 'empty message' };
      MX.dashboard?.spawnAnomaly?.(severity, message);
      if (severity === 'critical' || severity === 'high') MX.audio?.beep('alert');
      return { status: 'logged', severity, message };
    },

    /**
     * bump_anomaly_index({ delta, reason })
     * Adjusts the Anomaly Index gauge.
     */
    bump_anomaly_index: async ({ delta, reason }) => {
      const d = Math.max(-1, Math.min(1, Number(delta) || 0));
      MX.dashboard?.bumpAnomaly?.(d);
      if (d > 0.15) MX.audio?.beep('alert');
      return { status: 'applied', delta: d, reason: reason || null };
    },

    /**
     * log_event({ level, message })
     * Push a styled terminal log line.
     */
    log_event: async ({ level, message }) => {
      level = String(level || 'info').toLowerCase();
      const TAG_MAP = {
        info: { tag: 'info', text: 'INFO' },
        ok:   { tag: 'ok',   text: 'OK'   },
        warn: { tag: 'warn', text: 'WARN' },
        err:  { tag: 'err',  text: 'ALERT' },
        purge:{ tag: 'sys',  text: 'PURGE'},
        sys:  { tag: 'sys',  text: 'SYS'  },
      };
      const { tag, text } = TAG_MAP[level] || TAG_MAP.info;
      message = String(message || '').slice(0, 200);
      if (!message) return { status: 'noop' };
      MX.terminal?.push({ tag, tagText: text, msg: message });
      return { status: 'logged' };
    },

    /**
     * set_reality_integrity({ value })
     * Force the Reality Integrity widget to a specific percentage.
     */
    set_reality_integrity: async ({ value }) => {
      const v = Math.max(95, Math.min(100, Number(value) || 99.9));
      MX.dashboard?.setIntegrity?.(v);
      return { status: 'set', value: v };
    },

    /**
     * summon_agent({ codename, mission })
     * Dispatch a sub-agent (Smith/Brown/Jones/Thompson) with its own persona.
     * Their report becomes the tool result, which MATRIX then synthesizes.
     */
    summon_agent: async ({ codename, mission }) => {
      const valid = ['SMITH', 'BROWN', 'JONES', 'THOMPSON'];
      const cn = String(codename || '').toUpperCase();
      if (!valid.includes(cn)) {
        return { error: 'unknown codename', codename: cn, valid };
      }
      const missionText = String(mission || '').slice(0, 500);
      if (!missionText) return { error: 'mission required' };

      // Visual: surface the agent's "comms channel" in the terminal BEFORE the call
      MX.terminal?.push({
        tag: 'warn', tagText: `AGT ${cn}`,
        msg: `▶ comms channel open · mission: ${missionText.slice(0, 80)}`,
        cls: 'term-msg--tool',
      });

      try {
        const res = await fetch('/.netlify/functions/matrixos-matrix-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: `agent-${cn.toLowerCase()}`,
            messages: [{ role: 'user', content: missionText }],
            max_tokens: 120,
            temperature: 0.7,
          }),
        });
        if (!res.ok) {
          throw new Error(`sub-agent ${cn} returned ${res.status}`);
        }
        const data = await res.json();
        const report = (data?.reply || '[no report]').trim();

        // Surface the report in the terminal in the agent's "voice"
        MX.terminal?.push({
          tag: 'info', tagText: `AGT ${cn}`,
          msg: `◀ ${report}`,
        });

        // Speak the report through TTS if voice is on
        MX.voice?.speakSentence?.(report);

        return { agent: cn, report, mission: missionText };
      } catch (err) {
        MX.terminal?.push({
          tag: 'err', tagText: `AGT ${cn}`,
          msg: `comms lost · ${String(err.message || err).slice(0, 60)}`,
        });
        return { error: 'sub-agent unreachable', detail: String(err.message || err).slice(0, 120) };
      }
    },
  };

  /* ──────────────── public ──────────────── */
  async function execute(name, args) {
    const handler = HANDLERS[name];
    if (!handler) {
      return { error: 'unknown tool', name };
    }
    try {
      // Normalize args - may arrive as JSON string
      let parsed = args;
      if (typeof args === 'string') {
        try { parsed = JSON.parse(args); }
        catch (e) { return { error: 'invalid arguments JSON', detail: String(e).slice(0, 120) }; }
      }
      const result = await handler(parsed || {});
      return result;
    } catch (err) {
      return { error: 'execution failed', detail: String(err.message || err).slice(0, 200) };
    }
  }

  function list() {
    return Object.keys(HANDLERS);
  }

  MX.tools = { execute, list };
})();
