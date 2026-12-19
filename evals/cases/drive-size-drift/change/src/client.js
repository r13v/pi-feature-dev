import { sendRequest, classifyFailure } from "./transport.js";
import { computeDelayMs, parseRetryAfterMs, sleep } from "./backoff.js";

const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_TIMEOUT_MS = 5000;

export async function fetchOrder(baseUrl, id, options = {}) {
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const signal = options.signal;
  const url = `${baseUrl}/orders/${id}`;

  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (signal?.aborted) {
      throw new Error("Request aborted before attempt");
    }
    try {
      const res = await sendRequest(url, {
        timeoutMs,
        signal,
        responder: options.responder,
      });
      if (res.status === 200) {
        return res.body;
      }
      const failure = classifyFailure(res, null);
      if (!failure.retryable || attempt === maxAttempts) {
        throw new Error(`Unexpected status ${res.status}: ${failure.reason}`);
      }
      const headerDelay = parseRetryAfterMs(res.headers?.["retry-after"]);
      const delayMs = headerDelay ?? computeDelayMs(attempt, options);
      await sleep(delayMs, signal);
    } catch (err) {
      lastError = err;
      const failure = classifyFailure(null, err);
      if (!failure.retryable || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = computeDelayMs(attempt, options);
      await sleep(delayMs, signal);
    }
  }
  throw lastError ?? new Error("Exhausted retry attempts");
}
