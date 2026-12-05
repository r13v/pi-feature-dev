import { VAT_RATES } from "./tax-rules.js";

export function calculateTax(subtotal, country) {
  const rate = VAT_RATES[country] ?? 0;
  return Math.round(subtotal * rate);
}
