import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateTax } from "../src/tax.js";
import { applyDiscount } from "../src/discount.js";

test("calculates EU VAT", () => {
  assert.equal(calculateTax(1000, "DE"), 190);
  assert.equal(calculateTax(1000, "US"), 0);
});

test("applies pro discount", () => {
  assert.equal(applyDiscount(1000, "pro"), 900);
});
