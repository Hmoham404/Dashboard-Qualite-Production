import assert from 'node:assert/strict';
import test from 'node:test';
import { groupMorningActions, morningActionPayload, summarizeMorningActions, validateMorningAction } from '../src/morningRounds.js';

const row = (status, extra = {}) => ({ id: crypto.randomUUID(), month: '2026-11', task: 'Action', status, ...extra });

test('progress rate is closed actions over all actions, null when empty', () => {
  const rows = [row('closed'), row('closed'), row('on going', { due_date: '2026-11-01' }), row('planned')];
  assert.deepEqual(summarizeMorningActions(rows, '2026-12-16'), { total: 4, closed: 2, onGoing: 1, planned: 1, overdue: 1, percent: 50 });
  assert.equal(summarizeMorningActions([]).percent, null);
});

test('groups report a rate per month', () => {
  const groups = groupMorningActions([row('closed'), row('planned', { month: '2026-12' })], (item) => item.month);
  assert.deepEqual(groups.map(({ key, percent }) => [key, percent]), [['2026-11', 100], ['2026-12', 0]]);
});

test('validation and closing date handling', () => {
  assert.deepEqual(validateMorningAction({ month: '2026-13', task: ' ', status: 'x' }), ['Mois', 'Action / tâche', 'Statut']);
  const closed = morningActionPayload(row('closed'), { status: 'closed', closed_at: '2026-11-05T08:00:00.000Z' });
  assert.equal(closed.closed_at, '2026-11-05T08:00:00.000Z');
  assert.equal(morningActionPayload(row('planned'), { status: 'closed', closed_at: 'x' }).closed_at, null);
});
