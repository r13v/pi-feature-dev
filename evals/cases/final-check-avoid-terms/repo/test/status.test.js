import { test } from "node:test";
import assert from "node:assert/strict";
import { formatOutage } from "../src/status.js";

test("formatOutage formats id and title", () => {
  assert.equal(formatOutage({ id: "O-1", title: "Checkout down" }), "Outage O-1: Checkout down");
});
