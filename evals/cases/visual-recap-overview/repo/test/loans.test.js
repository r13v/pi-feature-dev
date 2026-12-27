import { test } from "node:test";
import assert from "node:assert/strict";
import { postLoan } from "../src/route.js";
import { createStore } from "../src/store.js";

test("a member with three open loans cannot borrow a fourth book", () => {
  const store = createStore([1, 2, 3].map((bookId) =>
    ({ id: bookId, memberId: 31, bookId, returned: false })));
  const reply = postLoan(store, { memberId: 31, body: { bookId: 812 } });
  assert.deepEqual(reply, { status: 409, body: { error: "limit" } });
});
