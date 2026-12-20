export const SELF_PING_INTERVAL_MS = 5 * 60_000;

interface PingStatus {
  enabled: boolean;
  intervalSeconds: number;
  attempts: number;
  successes: number;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastHttpStatus: number | null;
}

const initialStatus = (intervalMs: number): PingStatus => ({
  enabled: false,
  intervalSeconds: intervalMs / 1000,
  attempts: 0,
  successes: 0,
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastHttpStatus: null,
});

export function createSelfPinger(
  origin: string,
  {
    intervalMs = SELF_PING_INTERVAL_MS,
    initialDelayMs = 30_000,
    timeoutMs = 15_000,
  } = {},
) {
  const url = new URL("/api/ping", origin);
  const status = { ...initialStatus(intervalMs), enabled: true };
  const stopped = new AbortController();
  let timer: ReturnType<typeof setTimeout>;

  function schedule(delay: number) {
    timer = setTimeout(() => void ping(), delay);
    timer.unref();
  }

  async function ping() {
    status.attempts++;
    status.lastAttemptAt = new Date().toISOString();
    status.lastHttpStatus = null;
    try {
      const response = await fetch(url, {
        cache: "no-store",
        redirect: "error",
        headers: { "Cache-Control": "no-cache", "X-Queue-Self-Ping": "1" },
        signal: AbortSignal.any([
          stopped.signal,
          AbortSignal.timeout(timeoutMs),
        ]),
      });
      status.lastHttpStatus = response.status;
      const body = await response.json();
      if (!response.ok || body.status !== "ok")
        throw new Error(`Unhealthy ping response: HTTP ${response.status}`);
      status.successes++;
      status.lastSuccessAt = new Date().toISOString();
      console.info(`[self-ping] HTTP ${response.status}`);
    } catch (error) {
      if (!stopped.signal.aborted)
        console.warn(
          "[self-ping] Request failed; retrying next interval:",
          error instanceof Error ? error.message : "Unknown error",
        );
    } finally {
      if (!stopped.signal.aborted) schedule(intervalMs);
    }
  }

  schedule(initialDelayMs);
  return {
    snapshot: () => ({ ...status }),
    stop() {
      status.enabled = false;
      clearTimeout(timer);
      stopped.abort();
    },
  };
}

const processState = globalThis as typeof globalThis & {
  queueSelfPinger?: ReturnType<typeof createSelfPinger>;
};

export function startSelfPing() {
  if (
    processState.queueSelfPinger ||
    process.env.NODE_ENV !== "production" ||
    process.env.RENDER !== "true" ||
    process.env.SELF_PING_ENABLED === "false" ||
    !process.env.RENDER_EXTERNAL_URL
  )
    return;

  try {
    processState.queueSelfPinger = createSelfPinger(
      process.env.RENDER_EXTERNAL_URL,
    );
    console.info(
      "[self-ping] Enabled: first call in 30s, then every 5 minutes.",
    );
  } catch {
    console.warn("[self-ping] Disabled: invalid RENDER_EXTERNAL_URL.");
  }
}

export function selfPingStatus() {
  return (
    processState.queueSelfPinger?.snapshot() ??
    initialStatus(SELF_PING_INTERVAL_MS)
  );
}
