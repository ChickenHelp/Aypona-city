// Compute rolling-window metrics from 5-minute bucket aggregates.

import type { BucketAggregate, WindowMetrics } from "./types.js";

export type WindowKey = "5m" | "1h" | "24h";

export const WINDOW_BUCKET_COUNTS: Record<WindowKey, number> = {
  // Each bucket is 5 minutes. Inclusive of the current bucket.
  "5m": 1,
  "1h": 12,
  "24h": 288,
};

export function aggregateWindow(
  buckets: BucketAggregate[],
  window: WindowKey,
): WindowMetrics {
  const slice = buckets.slice(-WINDOW_BUCKET_COUNTS[window]);
  const result: WindowMetrics = {
    window,
    invocations: 0,
    errors: 0,
    errorRate: 0,
    avgDurationMs: null,
    byFunction: {},
  };
  let durSum = 0;
  let durCount = 0;
  for (const b of slice) {
    result.invocations += b.invocations;
    result.errors += b.errors;
    durSum += b.durationSumMs;
    durCount += b.durationCount;
    for (const [fn, v] of Object.entries(b.byFunction)) {
      const prev = (result.byFunction[fn] ||= {
        invocations: 0,
        errors: 0,
        errorRate: 0,
      });
      prev.invocations += v.invocations;
      prev.errors += v.errors;
    }
  }
  result.errorRate =
    result.invocations > 0 ? result.errors / result.invocations : 0;
  for (const fn of Object.keys(result.byFunction)) {
    const v = result.byFunction[fn];
    v.errorRate = v.invocations > 0 ? v.errors / v.invocations : 0;
  }
  result.avgDurationMs = durCount > 0 ? durSum / durCount : null;
  return result;
}

export function buildSeries(
  buckets: BucketAggregate[],
): { bucket: string; invocations: number; errors: number }[] {
  return buckets.map((b) => ({
    bucket: b.bucket,
    invocations: b.invocations,
    errors: b.errors,
  }));
}
