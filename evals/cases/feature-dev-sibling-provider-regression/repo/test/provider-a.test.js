import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSchema } from "../src/schema.js";

test("provider A rejects examples keyword", () => {
  const out = normalizeSchema({ type: "object", properties: { a: { type: "string" } }, examples: [{}] });
  assert.equal("examples" in out, false);
});
