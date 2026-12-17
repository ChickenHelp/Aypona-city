/* ============================================================
   world-events.js — EventSource client for ambient world events
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  const ENDPOINT = '/os/apps/matrixos/api/world-events';
  const STORAGE_KEY = 'mx.world';

  let es = null;
  let enabled = false;
  let backoff = 2000;
  let backoffTimer = null;

  /* ─────────── event dispatcher ─────────── */
  function dispatch(ev) {
    if (!ev || typeof ev !== 'object') return;

    switch (ev.type) {
      case 'anomaly_spawn':
        MX.dashboard?.spawnAnomaly?.(ev.severity, ev.message);
        if (ev.severity === 'critical' || ev.severity === 'high') {
          MX.audio?.beep('alert');
        }
        // On mobile, badge the FEED tab so the user notices
        MX.mobile?.notify?.('feed', 1);
        break;

      case 'bump_anomaly':
        MX.dashboard?.bumpAnomaly?.(Number(ev.delta) || 0);
        break;

      case 'log_event': {
        const TAG = {
          info: { tag: 'info', text: 'INFO' },
          ok:   { tag: 'ok',   text: 'OK'   },
          warn: { tag: 'warn', text: 'WARN' },
          err:  { tag: 'err',  text: 'ALERT' },
          sys:  { tag: 'sys',  text: 'WORLD' },
        };
        const t = TAG[ev.level] || TAG.info;
        MX.terminal?.push({ tag: t.tag, tagText: t.text, msg: String(ev.message || '').slice(0, 200) });
        break;
      }

      case 'agent_redeploy':
        // Use existing deployProgrammatic — it logs + animates by itself
        MX.agents?.deployProgrammatic?.({
          target: ev.target,
          mission: ev.mission,
        });
        // Note: deployProgrammatic generates its own codename; the server's
        // codename is informational only (kept in case we want to match later).
        break;

      default:
        // Unknown event types ignored silently
        break;
    }
  }

  /* ─────────── connection ─────────── */
  function connect() {
    if (!enabled) return;
    if (es) return;

    try {
      es = new EventSource(ENDPOINT);
    } catch (err) {
      MX.terminal?.push({
        tag: 'err', tagText: 'WORLD',
        msg: 'failed to open world-events stream',
      });
      return;
    }

    es.onmessage = (e) => {
      backoff = 2000; // reset backoff on first successful message
      try {
        const data = JSON.parse(e.data);
        dispatch(data);
      } catch (_) {
        // ignore unparseable frames
      }
    };

    es.onerror = () => {
      // EventSource auto-reconnects with its own backoff, but if the endpoint
      // is missing entirely (e.g. local dev without netlify dev), close cleanly.
      if (es && es.readyState === EventSource.CLOSED) {
        es = null;
        if (enabled) {
          // Manual backoff retry with cap
          backoff = Math.min(backoff * 1.6, 30000);
          clearTimeout(backoffTimer);
          backoffTimer = setTimeout(connect, backoff);
        }
      }
    };
  }

  function disconnect() {
    clearTimeout(backoffTimer);
    if (es) {
      try { es.close(); } catch (_) {}
      es = null;
    }
  }

  /* ─────────── public ─────────── */
  function enable() {
    if (enabled) return;
    enabled = true;
    try { localStorage.setItem(STORAGE_KEY, '1'); } catch (_) {}
    connect();
    MX.terminal?.push({
      tag: 'ok', tagText: 'WORLD',
      msg: 'ambient telemetry feed engaged · the construct breathes',
    });
  }

  function disable() {
    enabled = false;
    try { localStorage.setItem(STORAGE_KEY, '0'); } catch (_) {}
    disconnect();
    MX.terminal?.push({
      tag: 'sys', tagText: 'WORLD',
      msg: 'telemetry severed · ambient feed paused',
    });
  }

  function toggle() {
    if (enabled) { disable(); return false; }
    enable();
    return true;
  }

  function restorePreference() {
    try { return localStorage.getItem(STORAGE_KEY) === '1'; }
    catch (_) { return false; }
  }

  MX.worldEvents = {
    enable, disable, toggle,
    isEnabled: () => enabled,
    restorePreference,
  };
})();
