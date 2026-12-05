export function serializeInvoiceResponse(invoice) {
  return {
    id: invoice.invoiceId,
    amountCents: invoice.amountCents,
    currency: invoice.currency,
  };
}
