import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSchema } from "../src/schema.js";

test("provider B requires additionalProperties untouched when omitted", () => {
  const out = normalizeSchema({ type: "object", properties: { a: { type: "string" } } });
  assert.equal("additionalProperties" in out, false);
  assert.deepEqual(out.properties, { a: { type: "string" } });
});
