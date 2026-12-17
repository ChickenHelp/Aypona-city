// GET /api/metrics
// Returns rolling-window metrics + the last 24h time series.

import type { Config, Context } from "@netlify/functions";
import { checkAuth, json, unauthorized } from "./_lib/auth.js";
import {
  aggregateWindow,
  buildSeries,
  WINDOW_BUCKET_COUNTS,
} from "./_lib/aggregator.js";
import { getBuckets, recentBucketKeys } from "./_lib/store.js";
import type { MetricsResponse } from "./_lib/types.js";

export default async (req: Request, _ctx: Context): Promise<Response> => {
  if (!checkAuth(req, "dashboard")) return unauthorized();

  try {
    // Pull enough buckets for the longest window.
    const longest = WINDOW_BUCKET_COUNTS["24h"];
    const keys = recentBucketKeys(Date.now(), longest);
    const buckets = await getBuckets(keys);

    const response: MetricsResponse = {
      windows: [
        aggregateWindow(buckets, "5m"),
        aggregateWindow(buckets, "1h"),
        aggregateWindow(buckets, "24h"),
      ],
      series: buildSeries(buckets),
      updatedAt: Date.now(),
    };
    return json(response);
  } catch (err) {
    console.error("metrics error", err);
    return json(
      { error: "metrics failure", detail: (err as Error).message },
      { status: 500 },
    );
  }
};

export const config: Config = { path: "/api/metrics" };
