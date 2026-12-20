export function createOrder(db, { id, customerId, amountUsd }) {
  return db.insert("orders", { id, customer_id: customerId, amount_usd: amountUsd });
}
