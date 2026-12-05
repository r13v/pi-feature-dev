export function applyDiscount(subtotal, tier) {
  if (tier === "enterprise") return Math.round(subtotal * 0.8);
  if (tier === "pro") return Math.round(subtotal * 0.9);
  return subtotal;
}
