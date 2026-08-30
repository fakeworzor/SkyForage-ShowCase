/**
 * Structured diagnostics for "works locally, fails in production" failures.
 *
 * Every line is a single JSON object prefixed with `SKYFORAGE_DIAG` so it can
 * be grepped out of a live tail:
 *
 *   npx wrangler pages deployment tail --project-name skyforage \
 *     | grep SKYFORAGE_DIAG
 *
 * Cloudflare groups log lines by request, so the tail already shows which
 * subrequests belong to one page load — no per-request counter needed here.
 *
 * The whole point is that the Workers runtime differs from local `next dev` in
 * ways that fail *silently*: a missing `nodejs_compat` flag makes `Buffer`
 * undefined (gear decodes to nothing), datacenter egress gets challenged by
 * other services' WAFs, and the free tier caps subrequests per request. Each of
 * those is logged explicitly rather than being swallowed.
 *
 * Never log the API key — only its presence.
 */

const TAG = "SKYFORAGE_DIAG";

/** `verbose` also logs successful fetches; default logs failures only. */
const VERBOSE = process.env.SKYFORAGE_DIAG === "verbose";

export function diag(event: string, fields: Record<string, unknown> = {}): void {
  let line: string;
  try {
    line = JSON.stringify({ event, ...fields });
  } catch {
    line = JSON.stringify({ event, serialize_error: true });
  }
  console.log(`${TAG} ${line}`);
}

/**
 * Environment capabilities that differ between local Node and Cloudflare's
 * workerd. Read this first when something works locally and not deployed.
 */
export function runtimeSnapshot(): Record<string, unknown> {
  const g = globalThis as Record<string, unknown>;
  const nav = g.navigator as { userAgent?: string } | undefined;
  const isWorkerd = nav?.userAgent === "Cloudflare-Workers";

  return {
    runtime: isWorkerd ? "workerd" : typeof g.process !== "undefined" ? "node" : "unknown",
    // Buffer is used by nbt.ts to decode inventories. On Workers it only exists
    // with the `nodejs_compat` flag set — without it every container decodes to
    // empty and safeDecode hides the error, so gear silently disappears.
    // Probed functionally, NOT via globalThis: bundlers inject Buffer as a
    // module binding, so `globalThis.Buffer` is undefined even where it works.
    has_buffer: probeBuffer(),
    has_decompression_stream: typeof g.DecompressionStream !== "undefined",
    has_hypixel_key: !!process.env?.HYPIXEL_API_KEY,
    node_env: process.env?.NODE_ENV ?? null,
  };
}

/** Round-trips a base64 decode exactly as nbt.ts does, so the answer reflects
 *  what that module will actually be able to do at runtime. */
function probeBuffer(): boolean {
  try {
    return typeof Buffer !== "undefined" && Buffer.from("QQ==", "base64").length === 1;
  } catch {
    return false;
  }
}

let snapshotLogged = false;
/** Logs the capability snapshot once per isolate (cheap, and one line per cold start). */
export function logRuntimeOnce(): void {
  if (snapshotLogged) return;
  snapshotLogged = true;
  diag("runtime_snapshot", runtimeSnapshot());
}

/** Response headers that explain an edge rejection. Never includes our own. */
const DIAG_HEADERS = [
  "server",
  "cf-ray",
  "cf-mitigated",
  "cf-cache-status",
  "content-type",
  "retry-after",
];

export function responseDiagnostics(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  for (const h of DIAG_HEADERS) {
    const v = res.headers.get(h);
    if (v) out[h] = v;
  }
  return out;
}

/**
 * Classifies *why* an outbound call failed, so the logs name a cause instead of
 * a status code. `challenged` is the one that is invisible locally: a
 * Cloudflare-protected origin issuing an interactive bot challenge to our
 * server, which no amount of retrying or header tuning can satisfy.
 */
export function classifyFailure(
  res: Response,
  body: string,
): "challenged" | "forbidden" | "rate_limited" | "server_error" | "client_error" {
  if (res.headers.get("cf-mitigated") || /just a moment|cf-browser-verification|challenge-platform/i.test(body)) {
    return "challenged";
  }
  if (res.status === 429) return "rate_limited";
  if (res.status === 403) return "forbidden";
  if (res.status >= 500) return "server_error";
  return "client_error";
}

export interface DiagFetchResult {
  res: Response;
  /** Populated only when the response was not ok — the body is consumed to read it. */
  body?: string;
  failure?: ReturnType<typeof classifyFailure>;
}

/**
 * fetch() wrapper that logs enough to diagnose an edge-only failure. On a
 * non-ok response the body IS consumed (to classify it) and handed back via
 * `body` — callers must use that rather than re-reading the stream.
 */
export async function diagFetch(
  label: string,
  url: string,
  init?: RequestInit,
): Promise<DiagFetchResult> {
  logRuntimeOnce();
  const started = Date.now();

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    // A throw here (rather than a status) usually means DNS/TLS/connect —
    // including Workers' subrequest cap, which surfaces as a TypeError.
    diag("fetch_threw", {
      label,
      host: safeHost(url),
      ms: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
      hint: /too many subrequests/i.test(String(err))
        ? "Workers caps subrequests per request (50 on the free tier) — unlimited locally"
        : undefined,
    });
    throw err;
  }

  const ms = Date.now() - started;

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const failure = classifyFailure(res, body);
    diag("fetch_failed", {
      label,
      host: safeHost(url),
      status: res.status,
      ms,
      failure,
      headers: responseDiagnostics(res),
      body: body.slice(0, 300),
      hint:
        failure === "challenged"
          ? "Origin's WAF issued a bot challenge to our egress IP. Cannot be solved server-side; the call must originate somewhere other than Cloudflare's edge."
          : undefined,
    });
    return { res, body, failure };
  }

  if (VERBOSE) diag("fetch_ok", { label, host: safeHost(url), status: res.status, ms });
  return { res };
}

/** Host only — query strings can carry identifiers we would rather not log. */
function safeHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "unparseable";
  }
}
