const MAX_OPEN = 3;

export function borrow(store, memberId, bookId) {
  const open = store.openLoans(memberId);
  if (open.length >= MAX_OPEN) throw new Error("limit");
  if (store.isLent(bookId)) throw new Error("already lent");
  return store.addLoan({ memberId, bookId });
}
