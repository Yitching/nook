import { expect, test } from 'vitest';
import type { Bill, Chore, Upkeep } from '../data/types';
import { monthDone, monthEntries } from './calendar';

const TODAY = '2026-12-10';
const chore = (id: string, nextDue: string | null, repeatEveryDays: number | null): Chore => ({ id, homeId: 'h', title: id, assigneeId: null, points: 5, nextDue, repeatEveryDays });
const job = (id: string, nextDue: string | null, over: Partial<Upkeep> = {}): Upkeep => ({ id, homeId: 'h', title: id, kind: 'task', repeatEveryMonths: null, nextDue, lastDone: null, notes: null, history: [], ...over });
const days = (chores: Chore[], upkeep: Upkeep[], month: string) =>
  [...monthEntries(chores, upkeep, month, TODAY)].flatMap(([day, list]) => list.map((e) => `${day.slice(5)} ${e.id}${e.expected ? '?' : ''}`)).sort();

test('works out later repeats, and marks them as expected', () => {
  expect(days([chore('bins', '2026-12-15', 7)], [], TODAY)).toEqual(['12-15 bins', '12-22 bins?', '12-29 bins?']);
  expect(days([chore('bins', '2026-12-15', 7)], [], '2027-01-20')).toEqual(['01-05 bins?', '01-12 bins?', '01-19 bins?', '01-26 bins?']);
  expect(days([], [job('aircon', '2026-12-20', { repeatEveryMonths: 3 })], '2027-03-01')).toEqual(['03-20 aircon?']);
  expect(days([], [job('kettle', '2026-12-20', { repeatEveryDays: 10 })], TODAY)).toEqual(['12-20 kettle', '12-30 kettle?']);
});

test('puts overdue things on today and counts on from there', () => {
  expect(days([chore('bins', '2026-12-01', 14)], [], TODAY)).toEqual(['12-10 bins', '12-24 bins?']);
  expect(days([], [job('filter', '2026-11-20')], TODAY)).toEqual(['12-10 filter']);
});

test('shows a warranty on the day it ends, once, and skips finished one-offs', () => {
  const upkeep = [job('fridge', '2026-12-05', { kind: 'warranty' }), job('done', null)];
  expect(days([chore('gone', null, null)], upkeep, TODAY)).toEqual(['12-05 fridge']);
});

test('puts bills on the day they are due, and keeps to it when one is late', () => {
  const bill = (id: string, nextDue: string | null, over: Partial<Bill> = {}): Bill => ({ id, homeId: 'h', title: id, amountCents: 100, payerId: null, repeatEveryMonths: 1, nextDue, dueDay: Number(nextDue?.slice(8) ?? 1), ...over });
  const at = (b: Bill, month: string) => [...monthEntries([], [], month, TODAY, [b])].flatMap(([d, l]) => l.map((e) => `${d.slice(5)}${e.expected ? '?' : ''}`)).sort();
  expect(at(bill('rent', '2026-12-31'), TODAY)).toEqual(['12-31']);
  expect(at(bill('rent', '2026-12-31'), '2027-02-01')).toEqual(['02-28?']);
  expect(at(bill('rent', '2026-12-31'), '2027-03-01')).toEqual(['03-31?']);
  // Overdue since the 5th: still to pay today, and next month's is on the 5th.
  expect(at(bill('late', '2026-12-05'), TODAY)).toEqual(['12-10']);
  expect(at(bill('late', '2026-12-05'), '2027-01-01')).toEqual(['01-05?']);
  expect(at(bill('milk', '2026-12-20', { repeatEveryMonths: null, repeatEveryDays: 7 }), TODAY)).toEqual(['12-20', '12-27?']);
  expect(at(bill('paid', null), TODAY)).toEqual([]);
});

test('knows what comes round every day', () => {
  const entries = [...monthEntries([chore('dishes', TODAY, 1)], [], TODAY, TODAY).values()].flat();
  expect(entries).toHaveLength(22);
  expect(entries.every((e) => e.daily)).toBe(true);
});

test('shows who did what on days gone by', () => {
  const days = monthDone({
    completions: [{ id: 'c1', choreId: 'mop', userId: 'jo', points: 5, completedOn: '2026-12-28' }, { id: 'c2', choreId: 'mop', userId: 'jo', points: 5, completedOn: '2026-11-28' }],
    upkeep: [{ id: 'u1', history: [{ id: 'r1', doneOn: '2026-12-28', by: 'ray', costCents: null, note: null }] }] as never,
    expenses: [],
  }, '2026-12-01');
  expect([...days.keys()]).toEqual(['2026-12-28']);
  expect(days.get('2026-12-28')!.map((d) => [d.kind, d.by, d.recordId])).toEqual([['chore', 'jo', undefined], ['upkeep', 'ray', 'r1']]);
});
