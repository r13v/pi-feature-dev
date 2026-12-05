import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateTax } from "../src/tax.js";
import { applyDiscount } from "../src/discount.js";

test("calculates EU VAT", () => {
  assert.equal(calculateTax(1000, "DE"), 190);
  assert.equal(calculateTax(1000, "US"), 0);
});

test("applies pro and enterprise discounts", () => {
  assert.equal(applyDiscount(1000, "pro"), 900);
  assert.equal(applyDiscount(1000, "enterprise"), 800);
});
