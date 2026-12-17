// Shared types used by both backend functions and frontend.
// Kept dependency-free so it can be imported anywhere.

export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

export interface LogEntry {
  ts: number; // epoch ms
  fn: string; // function name
  status: number; // HTTP status code
  duration?: number; // ms
  level?: LogLevel;
  message?: string;
  requestId?: string;
  path?: string;
  method?: string;
  // True when this was classified as an error (status >= 500 or level === ERROR)
  isError: boolean;
}

export interface BucketAggregate {
  bucket: string; // ISO 5-min bucket key
  invocations: number;
  errors: number;
  byFunction: Record<string, { invocations: number; errors: number }>;
  byStatus: Record<string, number>;
  durationSumMs: number;
  durationCount: number;
}

export interface WindowMetrics {
  window: "5m" | "1h" | "24h";
  invocations: number;
  errors: number;
  errorRate: number; // 0..1
  avgDurationMs: number | null;
  byFunction: Record<
    string,
    { invocations: number; errors: number; errorRate: number }
  >;
}

export interface MetricsResponse {
  windows: WindowMetrics[];
  series: { bucket: string; invocations: number; errors: number }[];
  updatedAt: number;
}

export interface ObservabilityConfig {
  // Global thresholds: error rate (0..1) above which an alert fires per window.
  // Set to null to disable that window.
  thresholds: {
    "5m": number | null;
    "1h": number | null;
    "24h": number | null;
  };
  // Minimum sample size before alerting (avoids alerts on 1/1 = 100%).
  minInvocations: {
    "5m": number;
    "1h": number;
    "24h": number;
  };
  // Per-function overrides (function name -> threshold per window).
  perFunction: Record<
    string,
    { "5m"?: number | null; "1h"?: number | null; "24h"?: number | null }
  >;
  // Cooldown in minutes — same alert won't be sent again within this period.
  cooldownMinutes: number;
  // Telegram delivery toggle (master switch).
  telegramEnabled: boolean;
  // Friendly site label printed in alerts.
  siteLabel: string;
  // Retention in hours for raw error log entries.
  errorRetentionHours: number;
}

export interface AlertRecord {
  id: string;
  ts: number;
  window: "5m" | "1h" | "24h";
  scope: "global" | string; // function name when scoped
  errorRate: number;
  threshold: number;
  invocations: number;
  errors: number;
  delivered: boolean;
  deliveryError?: string;
}

export const DEFAULT_CONFIG: ObservabilityConfig = {
  thresholds: { "5m": 0.1, "1h": 0.05, "24h": 0.02 },
  minInvocations: { "5m": 20, "1h": 100, "24h": 500 },
  perFunction: {},
  cooldownMinutes: 30,
  telegramEnabled: true,
  siteLabel: "netlify-site",
  errorRetentionHours: 24,
};
