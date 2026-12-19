import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchOrder } from "../src/client.js";

test("fetchOrder retries transient 503 and succeeds", async () => {
  let calls = 0;
  const body = await fetchOrder("https://example.test", "42", {
    baseDelayMs: 1,
    maxDelayMs: 5,
    responder: async (url) => {
      calls += 1;
      if (calls < 2) return { status: 503, headers: {}, body: null };
      return { status: 200, headers: {}, body: { url, id: "42" } };
    },
  });
  assert.equal(calls, 2);
  assert.equal(body.id, "42");
});

test("fetchOrder cancels on caller AbortSignal", async () => {
  const controller = new AbortController();
  controller.abort(new Error("caller cancelled"));
  await assert.rejects(
    () => fetchOrder("https://example.test", "42", { signal: controller.signal }),
    /aborted/i,
  );
});
