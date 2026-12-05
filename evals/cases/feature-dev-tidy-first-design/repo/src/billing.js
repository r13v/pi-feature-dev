export function processInvoice(order, notify) {
  let subtotal = 0;
  for (const line of order.lines) {
    subtotal += line.qty * line.unitCents;
  }
  const taxRate = order.country === "DE" ? 0.19 : order.country === "FR" ? 0.2 : 0.08;
  const tax = Math.round(subtotal * taxRate);
  const amountCents = subtotal + tax;
  const payload = {
    invoiceId: order.id,
    amountCents,
    currency: order.currency,
  };
  notify(payload);
  return payload;
}
