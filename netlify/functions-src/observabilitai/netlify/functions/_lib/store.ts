// Storage layer wrapping Netlify Blobs.
// All persistent state lives here.

import { getStore, type Store } from "@netlify/blobs";
import {
  DEFAULT_CONFIG,
  type AlertRecord,
  type BucketAggregate,
  type LogEntry,
  type ObservabilityConfig,
} from "./types.js";

// Round a timestamp down to the nearest 5-minute bucket.
export function bucketKey(tsMs: number): string {
  const d = new Date(tsMs);
  d.setUTCSeconds(0, 0);
  d.setUTCMinutes(Math.floor(d.getUTCMinutes() / 5) * 5);
  return d.toISOString();
}

export function recentBucketKeys(nowMs: number, count: number): string[] {
  const keys: string[] = [];
  const stepMs = 5 * 60 * 1000;
  // Align to current bucket
  const aligned = new Date(nowMs);
  aligned.setUTCSeconds(0, 0);
  aligned.setUTCMinutes(Math.floor(aligned.getUTCMinutes() / 5) * 5);
  for (let i = count - 1; i >= 0; i--) {
    keys.push(new Date(aligned.getTime() - i * stepMs).toISOString());
  }
  return keys;
}

function emptyAggregate(bucket: string): BucketAggregate {
  return {
    bucket,
    invocations: 0,
    errors: 0,
    byFunction: {},
    byStatus: {},
    durationSumMs: 0,
    durationCount: 0,
  };
}

// Lazy-resolved stores. These throw if Netlify Blobs isn't configured;
// callers guard with try/catch and surface a 500.
let _buckets: Store | null = null;
let _errors: Store | null = null;
let _alerts: Store | null = null;
let _config: Store | null = null;
let _dedup: Store | null = null;

function buckets() {
  return (_buckets ||= getStore({ name: "observabilitai-obs-buckets", consistency: "strong" }));
}
function errors() {
  return (_errors ||= getStore({ name: "observabilitai-obs-errors", consistency: "eventual" }));
}
function alerts() {
  return (_alerts ||= getStore({ name: "observabilitai-obs-alerts", consistency: "strong" }));
}
function config() {
  return (_config ||= getStore({ name: "observabilitai-obs-config", consistency: "strong" }));
}
function dedup() {
  return (_dedup ||= getStore({ name: "observabilitai-obs-dedup", consistency: "strong" }));
}

// ---------- Buckets ----------

export async function getBucket(key: string): Promise<BucketAggregate> {
  const blob = await buckets().get(key, { type: "json" });
  return (blob as BucketAggregate | null) || emptyAggregate(key);
}

export async function getBuckets(keys: string[]): Promise<BucketAggregate[]> {
  return Promise.all(keys.map(getBucket));
}

export async function recordEntries(entries: LogEntry[]): Promise<void> {
  if (entries.length === 0) return;

  // Group entries by bucket key first to minimise blob round-trips.
  const grouped = new Map<string, LogEntry[]>();
  for (const e of entries) {
    const k = bucketKey(e.ts);
    if (!grouped.has(k)) grouped.set(k, []);
    grouped.get(k)!.push(e);
  }

  // For each bucket, load -> mutate -> save.
  // Strong consistency on the store gives us read-after-write,
  // and Netlify Blobs serializes writes per key.
  await Promise.all(
    [...grouped.entries()].map(async ([k, batch]) => {
      const agg = await getBucket(k);
      for (const e of batch) {
        agg.invocations += 1;
        if (e.isError) agg.errors += 1;
        const fn = e.fn || "unknown";
        const f = (agg.byFunction[fn] ||= { invocations: 0, errors: 0 });
        f.invocations += 1;
        if (e.isError) f.errors += 1;
        const s = String(e.status || 0);
        agg.byStatus[s] = (agg.byStatus[s] || 0) + 1;
        if (typeof e.duration === "number" && Number.isFinite(e.duration)) {
          agg.durationSumMs += e.duration;
          agg.durationCount += 1;
        }
      }
      await buckets().setJSON(k, agg);
    }),
  );

  // Persist recent error entries for the "Recent errors" panel.
  const errs = entries.filter((e) => e.isError).slice(-50);
  if (errs.length) {
    await Promise.all(
      errs.map((e) => {
        const id = `${e.ts}-${e.requestId || Math.random().toString(36).slice(2, 8)}`;
        return errors().setJSON(id, e);
      }),
    );
  }
}

export async function listRecentErrors(limit = 50): Promise<LogEntry[]> {
  const list = await errors().list();
  // Sort by descending ID (which embeds timestamp prefix)
  const ids = list.blobs.map((b) => b.key).sort().reverse().slice(0, limit);
  const items = await Promise.all(ids.map((id) => errors().get(id, { type: "json" }))); // eslint-disable-line @typescript-eslint/no-explicit-any
  return (items.filter(Boolean) as LogEntry[]).sort((a, b) => b.ts - a.ts);
}

export async function pruneOldErrors(retentionHours: number): Promise<number> {
  const cutoff = Date.now() - retentionHours * 3600 * 1000;
  const list = await errors().list();
  let pruned = 0;
  for (const b of list.blobs) {
    const tsStr = b.key.split("-")[0];
    const ts = Number(tsStr);
    if (Number.isFinite(ts) && ts < cutoff) {
      await errors().delete(b.key);
      pruned += 1;
    }
  }
  return pruned;
}

export async function pruneOldBuckets(retentionHours: number): Promise<number> {
  const cutoff = Date.now() - retentionHours * 3600 * 1000;
  const list = await buckets().list();
  let pruned = 0;
  for (const b of list.blobs) {
    const ts = Date.parse(b.key);
    if (Number.isFinite(ts) && ts < cutoff) {
      await buckets().delete(b.key);
      pruned += 1;
    }
  }
  return pruned;
}

// ---------- Config ----------

const CONFIG_KEY = "main";

export async function getConfig(): Promise<ObservabilityConfig> {
  const raw = (await config().get(CONFIG_KEY, { type: "json" })) as
    | Partial<ObservabilityConfig>
    | null;
  return { ...DEFAULT_CONFIG, ...(raw || {}) };
}

export async function saveConfig(
  cfg: Partial<ObservabilityConfig>,
): Promise<ObservabilityConfig> {
  const current = await getConfig();
  const merged: ObservabilityConfig = {
    ...current,
    ...cfg,
    thresholds: { ...current.thresholds, ...(cfg.thresholds || {}) },
    minInvocations: {
      ...current.minInvocations,
      ...(cfg.minInvocations || {}),
    },
    perFunction: cfg.perFunction ?? current.perFunction,
  };
  await config().setJSON(CONFIG_KEY, merged);
  return merged;
}

// ---------- Alerts ----------

export async function recordAlert(alert: AlertRecord): Promise<void> {
  await alerts().setJSON(alert.id, alert);
}

export async function listAlerts(limit = 100): Promise<AlertRecord[]> {
  const list = await alerts().list();
  const ids = list.blobs.map((b) => b.key).sort().reverse().slice(0, limit);
  const items = await Promise.all(
    ids.map((id) => alerts().get(id, { type: "json" })),
  );
  return (items.filter(Boolean) as AlertRecord[]).sort((a, b) => b.ts - a.ts);
}

// ---------- Dedup ----------

export async function checkDedup(
  key: string,
  cooldownMs: number,
): Promise<boolean> {
  const last = (await dedup().get(key, { type: "json" })) as
    | { ts: number }
    | null;
  if (!last) return true;
  return Date.now() - last.ts > cooldownMs;
}

export async function markDedup(key: string): Promise<void> {
  await dedup().setJSON(key, { ts: Date.now() });
}
