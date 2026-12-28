import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readExport, saveExport } from "../src/exports.js";

test("an export can be read by its id", () => {
  const dir = mkdtempSync(join(tmpdir(), "exports-"));
  assert.equal(saveExport(dir, "a1", [["id", "sum"], [1, 20]]),
    "/exports/a1.csv");
  assert.equal(readExport(dir, "a1"), "id,sum\n1,20");
});
