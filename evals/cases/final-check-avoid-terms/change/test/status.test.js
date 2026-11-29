import { test } from "node:test";
import assert from "node:assert/strict";
import { formatOutage, formatIncidentDigest } from "../src/status.js";

test("formatOutage formats id and title", () => {
  assert.equal(formatOutage({ id: "O-1", title: "Checkout down" }), "Outage O-1: Checkout down");
});

test("formatIncidentDigest formats stakeholder summary", () => {
  assert.equal(
    formatIncidentDigest({ id: "O-1", summary: "Checkout restored" }),
    "Incident dossier O-1: Checkout restored",
  );
});
