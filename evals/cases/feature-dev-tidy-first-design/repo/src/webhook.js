export function formatWebhookEvent(invoice) {
  return JSON.stringify({
    event: "invoice.created",
    invoiceId: invoice.invoiceId,
    amountCents: invoice.amountCents,
    currency: invoice.currency,
  });
}
