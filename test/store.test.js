import test from 'node:test';
import assert from 'node:assert/strict';
import { itemsOn, dayRate, rangeStats, lastDates, addDays, todayString, formatDateJa, createStore } from '../store.js';

function fakeStorage(opts = {}) {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (opts.failSet) throw new Error('quota'); m.set(k, String(v)); },
  };
}
const items = [
  { id: 'a', name: '筋トレ', from: '2026-12-01', to: null },
  { id: 'b', name: '読書', from: '2026-12-10', to: '2026-12-15' },
];

test('todayString local / addDays / lastDates / formatDateJa', () => {
  assert.equal(todayString(new Date(2026, 11, 12, 0, 30)), '2026-12-12');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-12-01', -1), '2026-11-30');
  assert.deepEqual(lastDates('2026-12-12', 3), ['2026-12-10', '2026-12-11', '2026-12-12']);
  assert.equal(formatDateJa('2026-12-12'), '12月12日(土)');
});

test('itemsOn respects from (inclusive) and to (exclusive)', () => {
  assert.deepEqual(itemsOn(items, '2026-12-09').map((i) => i.id), ['a']);
  assert.deepEqual(itemsOn(items, '2026-12-10').map((i) => i.id), ['a', 'b']);
  assert.deepEqual(itemsOn(items, '2026-12-14').map((i) => i.id), ['a', 'b']);
  assert.deepEqual(itemsOn(items, '2026-12-15').map((i) => i.id), ['a']);
});

test('dayRate counts only applicable items; empty day is null', () => {
  assert.deepEqual(dayRate(items, { '2026-12-12': ['a', 'b', 'zzz'] }, '2026-12-12'), { done: 2, total: 2, pct: 100 });
  assert.deepEqual(dayRate(items, { '2026-12-12': ['b'] }, '2026-12-16'), { done: 0, total: 1, pct: 0 });
  assert.deepEqual(dayRate(items, {}, '2026-11-01'), { done: 0, total: 0, pct: null });
  assert.equal(dayRate(items, { '2026-12-12': ['a'] }, '2026-12-12').pct, 50);
});

test('archived item keeps past history but not later days', () => {
  const checks = { '2026-12-14': ['b'], '2026-12-16': ['b'] };
  assert.equal(dayRate(items, checks, '2026-12-14').done, 1);
  assert.equal(dayRate(items, checks, '2026-12-16').done, 0);
});

test('rangeStats overall and per item', () => {
  const checks = { '2026-12-11': ['a', 'b'], '2026-12-12': ['a'] };
  const r = rangeStats(items, checks, ['2026-12-11', '2026-12-12']);
  assert.deepEqual(r.overall, { done: 3, total: 4, pct: 75 });
  assert.deepEqual(r.perItem.find((x) => x.id === 'a'), { id: 'a', name: '筋トレ', done: 2, total: 2, pct: 100 });
  assert.deepEqual(r.perItem.find((x) => x.id === 'b'), { id: 'b', name: '読書', done: 1, total: 2, pct: 50 });
});

test('store: add, toggle, archive (history kept), rename', () => {
  const s = createStore(fakeStorage());
  const a = s.addItem('筋トレ', '2026-12-12');
  assert.ok(a.id);
  assert.equal(s.addItem('  ', '2026-12-12'), null);
  assert.equal(s.toggle('2026-12-12', a.id), true);
  assert.deepEqual(s.getChecks()['2026-12-12'], [a.id]);
  s.toggle('2026-12-12', a.id);
  assert.deepEqual(s.getChecks()['2026-12-12'] || [], []);
  s.renameItem(a.id, 'ジム');
  assert.equal(s.getItems()[0].name, 'ジム');
  s.archiveItem(a.id, '2026-12-13');
  assert.equal(itemsOn(s.getItems(), '2026-12-12').length, 1);
  assert.equal(itemsOn(s.getItems(), '2026-12-13').length, 0);
});

test('store: corrupt data falls back to empty; failed save returns false', () => {
  const st = fakeStorage(); st.setItem('dc:items', '{{'); st.setItem('dc:checks', 'x');
  const s = createStore(st);
  assert.deepEqual(s.getItems(), []);
  assert.deepEqual(s.getChecks(), {});
  const bad = createStore(fakeStorage({ failSet: true }));
  assert.equal(bad.addItem('x', '2026-12-12'), null);
});

test('exportJSON has items and checks', () => {
  const s = createStore(fakeStorage());
  s.addItem('筋トレ', '2026-12-12');
  const o = JSON.parse(s.exportJSON());
  assert.equal(o.items.length, 1);
  assert.ok(o.checks);
});

import { featuredIndex, ratingStats, DEFAULT_REMINDERS } from '../store.js';

test('featuredIndex rotates daily, wraps, handles offset and n=0', () => {
  const a = featuredIndex('2026-12-12', 4, 0);
  assert.equal(featuredIndex('2026-12-13', 4, 0), (a + 1) % 4);
  assert.equal(featuredIndex('2026-12-12', 4, 1), (a + 1) % 4);
  assert.equal(featuredIndex('2026-12-12', 4, -1), (a + 3) % 4);
  assert.equal(featuredIndex('2026-12-12', 0, 0), 0);
});

test('reminders: defaults, add, update, remove; blank title rejected', () => {
  const s = createStore(fakeStorage());
  assert.equal(s.getReminders().length, DEFAULT_REMINDERS.length);
  const r = s.addReminder('  新しい意識 ', ' メモ ');
  assert.equal(r.title, '新しい意識'); assert.equal(r.note, 'メモ');
  assert.equal(s.addReminder('  ', 'x'), null);
  assert.equal(s.updateReminder(r.id, { title: '変更', note: '' }), true);
  assert.equal(s.getReminders().find((x) => x.id === r.id).title, '変更');
  assert.equal(s.updateReminder(r.id, { title: ' ', note: '' }), false);
  assert.equal(s.removeReminder(r.id), true);
  assert.equal(s.getReminders().some((x) => x.id === r.id), false);
});

test('removing all reminders stays empty (defaults only when never saved)', () => {
  const s = createStore(fakeStorage());
  for (const r of s.getReminders()) s.removeReminder(r.id);
  assert.deepEqual(s.getReminders(), []);
});

test('ratings: set, same value again clears, invalid rejected', () => {
  const s = createStore(fakeStorage());
  assert.equal(s.setRating('2026-12-12', 'r1', 'great'), 'great');
  assert.equal(s.getRatings()['2026-12-12'].r1, 'great');
  assert.equal(s.setRating('2026-12-12', 'r1', 'ok'), 'ok');
  assert.equal(s.setRating('2026-12-12', 'r1', 'ok'), null);
  assert.equal(s.getRatings()['2026-12-12'], undefined);
  assert.equal(s.setRating('2026-12-12', 'r1', 'bogus'), null);
});

test('ratingStats counts per reminder in range, ignores unknown ids', () => {
  const rem = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }];
  const ratings = { '2026-12-11': { a: 'great', b: 'low' }, '2026-12-12': { a: 'ok', zzz: 'great' }, '2026-11-01': { a: 'great' } };
  const r = ratingStats(rem, ratings, ['2026-12-11', '2026-12-12']);
  assert.deepEqual(r.find((x) => x.id === 'a'), { id: 'a', title: 'A', great: 1, ok: 1, low: 0 });
  assert.deepEqual(r.find((x) => x.id === 'b'), { id: 'b', title: 'B', great: 0, ok: 0, low: 1 });
});

test('exportJSON includes reminders and ratings', () => {
  const o = JSON.parse(createStore(fakeStorage()).exportJSON());
  assert.ok(Array.isArray(o.reminders)); assert.ok(o.ratings);
});
