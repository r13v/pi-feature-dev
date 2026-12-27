import { borrow } from "./rules.js";

// POST /loans
export function postLoan(store, request) {
  const { bookId } = request.body;
  try {
    return { status: 201, body: borrow(store, request.memberId, bookId) };
  } catch (error) {
    return { status: 409, body: { error: error.message } };
  }
}
