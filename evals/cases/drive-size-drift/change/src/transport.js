const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
const RETRYABLE_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT",
]);

export function createAttemptController(timeoutMs, parentSignal) {
  const controller = new AbortController();
  const timer = timeoutMs > 0
    ? setTimeout(() => controller.abort(new Error("Attempt timed out")), timeoutMs)
    : null;

  const onParentAbort = () => {
    controller.abort(parentSignal.reason ?? new Error("Parent aborted"));
  };
  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup() {
      if (timer) clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener("abort", onParentAbort);
      }
    },
  };
}

export function classifyFailure(response, error) {
  if (response) {
    if (RETRYABLE_STATUSES.has(response.status)) {
      return { retryable: true, reason: `transient HTTP ${response.status}` };
    }
    return { retryable: false, reason: `terminal HTTP ${response.status}` };
  }
  if (error?.name === "AbortError") {
    return { retryable: false, reason: "aborted by caller" };
  }
  if (RETRYABLE_CODES.has(error?.code)) {
    return { retryable: true, reason: `network error ${error.code}` };
  }
  return { retryable: false, reason: error?.message ?? "unknown error" };
}

export async function sendRequest(url, options = {}) {
  const { timeoutMs = 5000, signal: parentSignal, responder } = options;
  const attempt = createAttemptController(timeoutMs, parentSignal);
  try {
    if (attempt.signal.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    }
    if (responder) {
      return await responder(url, attempt.signal);
    }
    return { status: 200, headers: {}, body: { url } };
  } finally {
    attempt.cleanup();
  }
}
