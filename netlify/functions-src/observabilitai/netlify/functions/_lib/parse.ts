// Parse incoming intake payloads into normalized LogEntry[].
// Supports:
//   1. Netlify Log Drain format (array of records or NDJSON)
//   2. Simple instrumentation format: { function, status, duration, ... }
//   3. Bulk instrumentation: { entries: [...] }

import type { LogEntry, LogLevel } from "./types.js";

interface NetlifyDrainRecord {
  log_type?: string;
  level?: string;
  message?: string;
  request_id?: string;
  request_path?: string;
  method?: string;
  status_code?: number;
  function_name?: string;
  duration?: number;
  timestamp?: string;
  site_id?: string;
}

interface SimpleEntry {
  function?: string;
  fn?: string;
  status?: number;
  status_code?: number;
  duration?: number;
  timestamp?: string | number;
  ts?: number;
  message?: string;
  level?: string;
  request_id?: string;
  request_path?: string;
  method?: string;
}

function normalizeLevel(s: string | undefined): LogLevel | undefined {
  if (!s) return undefined;
  const up = s.toUpperCase();
  if (up === "DEBUG" || up === "INFO" || up === "WARN" || up === "ERROR") {
    return up;
  }
  return undefined;
}

function toMs(t: string | number | undefined): number {
  if (typeof t === "number") return t;
  if (typeof t === "string") {
    const parsed = Date.parse(t);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function fromDrainRecord(r: NetlifyDrainRecord): LogEntry | null {
  // Only consider function-related records.
  if (
    r.log_type &&
    !["functions", "function", "edge_function", "edge-functions"].includes(
      r.log_type,
    )
  ) {
    return null;
  }
  const ts = toMs(r.timestamp);
  const status = r.status_code ?? 0;
  const level = normalizeLevel(r.level);
  const isError =
    (status >= 500 && status < 600) || level === "ERROR";
  return {
    ts,
    fn: r.function_name || "unknown",
    status,
    duration: r.duration,
    level,
    message: r.message,
    requestId: r.request_id,
    path: r.request_path,
    method: r.method,
    isError,
  };
}

function fromSimple(r: SimpleEntry): LogEntry | null {
  const fn = r.function || r.fn;
  if (!fn) return null;
  const status = r.status ?? r.status_code ?? 0;
  const level = normalizeLevel(r.level);
  const ts = r.ts ?? toMs(r.timestamp);
  const isError =
    (status >= 500 && status < 600) || level === "ERROR";
  return {
    ts,
    fn,
    status,
    duration: r.duration,
    level,
    message: r.message,
    requestId: r.request_id,
    path: r.request_path,
    method: r.method,
    isError,
  };
}

export async function parseIntake(req: Request): Promise<LogEntry[]> {
  const ct = req.headers.get("content-type") || "";
  const text = await req.text();
  if (!text.trim()) return [];

  // Try NDJSON first if hinted.
  if (ct.includes("ndjson") || ct.includes("text/plain")) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const out: LogEntry[] = [];
    for (const line of lines) {
      try {
        const obj = JSON.parse(line);
        const e = parseAny(obj);
        if (e) out.push(e);
      } catch {
        // skip malformed line
      }
    }
    return out;
  }

  // JSON body.
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }

  // Array (Netlify Log Drain default format)
  if (Array.isArray(parsed)) {
    return parsed
      .map((r) => parseAny(r))
      .filter((x): x is LogEntry => x !== null);
  }

  // { entries: [...] } bulk
  if (
    parsed &&
    typeof parsed === "object" &&
    Array.isArray((parsed as { entries?: unknown[] }).entries)
  ) {
    return (parsed as { entries: unknown[] }).entries
      .map((r) => parseAny(r))
      .filter((x): x is LogEntry => x !== null);
  }

  // Single object
  const single = parseAny(parsed);
  return single ? [single] : [];
}

function parseAny(obj: unknown): LogEntry | null {
  if (!obj || typeof obj !== "object") return null;
  const r = obj as Record<string, unknown>;
  // Heuristic: drain records have `log_type` or `function_name`
  if ("log_type" in r || "function_name" in r) {
    return fromDrainRecord(r as NetlifyDrainRecord);
  }
  return fromSimple(r as SimpleEntry);
}
