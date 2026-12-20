CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  amount_usd INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
