export function listOrders(store, filter = {}) {
  return store.all().filter((order) => {
    if (filter.status && order.status !== filter.status) return false;
    return true;
  });
}
