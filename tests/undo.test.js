import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUndo } from '../js/undo.js';

test('anulează: păstrează datele de dinainte, se folosește o singură dată', () => {
  const u = createUndo();
  const state = { transactions: [{ id: 'a', amount: 10 }, { id: 'b', amount: 20 }] };
  assert.equal(u.pending, false);
  assert.equal(u.take(), null);
  u.save(state);
  state.transactions = state.transactions.filter((t) => t.id !== 'a'); // ștergerea
  state.transactions[0].amount = 99; // o modificare pe obiectul rămas nu atinge copia
  assert.equal(u.pending, true);
  const before = u.take();
  assert.deepEqual(before.transactions, [{ id: 'a', amount: 10 }, { id: 'b', amount: 20 }]);
  assert.equal(u.pending, false);
  assert.equal(u.take(), null, 'a doua oară nu mai e nimic de anulat');
  u.save(state);
  u.clear();
  assert.equal(u.take(), null, 'după ce dispare mesajul nu se mai poate anula');
});
