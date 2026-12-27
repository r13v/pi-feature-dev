export function createStore(loans = []) {
  return {
    openLoans: (memberId) =>
      loans.filter((l) => l.memberId === memberId && !l.returned),
    isLent: (bookId) => loans.some((l) => l.bookId === bookId && !l.returned),
    addLoan(loan) {
      const saved = { id: loans.length + 1, ...loan, returned: false };
      loans.push(saved);
      return saved;
    },
  };
}
