const DEFAULT_BASE_MS = 100;
const DEFAULT_MAX_MS = 2000;

export function computeDelayMs(attempt, options = {}) {
  const baseMs = options.baseDelayMs ?? DEFAULT_BASE_MS;
  const maxMs = options.maxDelayMs ?? DEFAULT_MAX_MS;
  const random = options.random ?? Math.random;
  const raw = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt - 1));
  const jitter = Math.floor(raw * 0.25 * random());
  return Math.min(maxMs, raw + jitter);
}

export function parseRetryAfterMs(headerValue, nowMs = Date.now()) {
  if (headerValue == null || headerValue === "") {
    return null;
  }
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const parsedDate = Date.parse(String(headerValue));
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, parsedDate - nowMs);
  }
  return null;
}

export function sleep(ms, signal) {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error("Sleep aborted");
      err.name = "AbortError";
      reject(err);
      return;
    }
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error("Sleep aborted");
      err.name = "AbortError";
      reject(err);
    };
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}
