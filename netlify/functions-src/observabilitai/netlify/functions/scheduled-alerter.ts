// Scheduled function: evaluates thresholds and sends Telegram alerts.
// Runs every 5 minutes via Netlify scheduled functions.

import type { Config } from "@netlify/functions";
import {
  aggregateWindow,
  WINDOW_BUCKET_COUNTS,
  type WindowKey,
} from "./_lib/aggregator.js";
import {
  checkDedup,
  getBuckets,
  getConfig,
  markDedup,
  pruneOldBuckets,
  pruneOldErrors,
  recentBucketKeys,
  recordAlert,
} from "./_lib/store.js";
import { buildAlertMessage, sendTelegram } from "./_lib/telegram.js";
import type {
  AlertRecord,
  ObservabilityConfig,
  WindowMetrics,
} from "./_lib/types.js";

function shortId(): string {
  return (
    Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
  ).toUpperCase();
}

interface Candidate {
  scope: "global" | string;
  window: WindowKey;
  errorRate: number;
  threshold: number;
  invocations: number;
  errors: number;
}

function evaluateGlobal(
  m: WindowMetrics,
  cfg: ObservabilityConfig,
): Candidate | null {
  const w = m.window;
  const threshold = cfg.thresholds[w];
  const minInvoc = cfg.minInvocations[w];
  if (threshold == null) return null;
  if (m.invocations < minInvoc) return null;
  if (m.errorRate <= threshold) return null;
  return {
    scope: "global",
    window: w,
    errorRate: m.errorRate,
    threshold,
    invocations: m.invocations,
    errors: m.errors,
  };
}

function evaluatePerFunction(
  m: WindowMetrics,
  cfg: ObservabilityConfig,
): Candidate[] {
  const out: Candidate[] = [];
  for (const [fn, override] of Object.entries(cfg.perFunction || {})) {
    const threshold = override[m.window];
    if (threshold == null) continue;
    const v = m.byFunction[fn];
    if (!v) continue;
    if (v.invocations < cfg.minInvocations[m.window]) continue;
    if (v.errorRate <= threshold) continue;
    out.push({
      scope: fn,
      window: m.window,
      errorRate: v.errorRate,
      threshold,
      invocations: v.invocations,
      errors: v.errors,
    });
  }
  return out;
}

export default async (): Promise<void> => {
  const cfg = await getConfig();
  const longest = WINDOW_BUCKET_COUNTS["24h"];
  const keys = recentBucketKeys(Date.now(), longest);
  const buckets = await getBuckets(keys);

  const windows: WindowMetrics[] = [
    aggregateWindow(buckets, "5m"),
    aggregateWindow(buckets, "1h"),
    aggregateWindow(buckets, "24h"),
  ];

  const candidates: Candidate[] = [];
  for (const m of windows) {
    const g = evaluateGlobal(m, cfg);
    if (g) candidates.push(g);
    candidates.push(...evaluatePerFunction(m, cfg));
  }

  const cooldownMs = cfg.cooldownMinutes * 60 * 1000;

  for (const c of candidates) {
    const dedupKey = `${c.scope}:${c.window}`;
    const allowed = await checkDedup(dedupKey, cooldownMs);
    if (!allowed) continue;

    const alert: AlertRecord = {
      id: `${Date.now()}-${shortId()}`,
      ts: Date.now(),
      window: c.window,
      scope: c.scope,
      errorRate: c.errorRate,
      threshold: c.threshold,
      invocations: c.invocations,
      errors: c.errors,
      delivered: false,
    };

    if (cfg.telegramEnabled) {
      try {
        const text = buildAlertMessage({
          siteLabel: cfg.siteLabel || "netlify-site",
          scope: c.scope,
          window: c.window,
          errorRate: c.errorRate,
          threshold: c.threshold,
          invocations: c.invocations,
          errors: c.errors,
        });
        await sendTelegram({ text });
        alert.delivered = true;
      } catch (err) {
        alert.delivered = false;
        alert.deliveryError = (err as Error).message;
        console.error("telegram delivery failed", err);
      }
    }

    await recordAlert(alert);
    await markDedup(dedupKey);
  }

  // Housekeeping
  try {
    await pruneOldErrors(cfg.errorRetentionHours);
    await pruneOldBuckets(48);
  } catch (err) {
    console.error("housekeeping error", err);
  }
};

export const config: Config = {
  schedule: "*/5 * * * *",
};
