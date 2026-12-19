export function formatOrderSummary(order) {
  return `${order.id}: ${order.totalCents} (${order.status})`;
}
