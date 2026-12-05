export function applyDiscount(subtotal, tier) {
  if (tier === "pro") return Math.round(subtotal * 0.9);
  return subtotal;
}
