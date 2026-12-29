import { describe, expect, it } from 'vitest';
import { addMonths, today } from './dates';
import { changeRecord, readHistory, recordDone, removeRecord } from './upkeepHistory';

const t = today();
const rec = (doneOn: string, over = {}) => ({ doneOn, by: 'me', costCents: null, note: null, ...over });
const job = (over = {}) => ({ repeatEveryMonths: 3, repeatEveryDays: null, nextDue: addMonths(t, 1), lastDone: addMonths(t, -2), history: readHistory(undefined, addMonths(t, -2)), ...over });

describe('upkeep history', () => {
  it('starts from the last date a job already had, and ignores junk', () => {
    expect(readHistory(undefined, '2026-10-02')).toEqual([{ id: 'on-2026-10-02', doneOn: '2026-10-02', by: null, costCents: null, note: null }]);
    expect(readHistory(undefined, null)).toEqual([]);
    expect(readHistory([null, 3, { doneOn: 'x' }, { id: 'a', doneOn: '2026-01-01', costCents: -4, note: 7 }], null)).toEqual([{ id: 'a', doneOn: '2026-01-01', by: null, costCents: null, note: null }]);
  });
  it('keeps every time, newest first, and counts on from the latest', () => {
    const after = recordDone(job(), 'a', rec(t, { costCents: 12000, note: ' CoolAir ' }));
    expect(after.history.map((r) => r.doneOn)).toEqual([t, addMonths(t, -2)]);
    expect(after.history[0]).toMatchObject({ costCents: 12000, note: 'CoolAir' });
    expect(after).toMatchObject({ lastDone: t, nextDue: addMonths(t, 3) });
  });
  it('filling in an old one leaves the due date alone', () => {
    expect(recordDone(job(), 'a', rec(addMonths(t, -8)))).toMatchObject({ lastDone: addMonths(t, -2), nextDue: addMonths(t, 1) });
    expect(recordDone(job({ lastDone: null, history: [] }), 'a', rec(addMonths(t, -12)))).toMatchObject({ lastDone: addMonths(t, -12), nextDue: addMonths(t, 1) });
  });
  it('finishes a one-off', () => {
    expect(recordDone(job({ repeatEveryMonths: null, lastDone: null, history: [] }), 'a', rec(t))).toMatchObject({ lastDone: t, nextDue: null });
  });
  it('changing the latest date moves the due date with it, unless that was set by hand', () => {
    const id = `on-${addMonths(t, -2)}`;
    expect(changeRecord(job(), id, rec(addMonths(t, -1)))).toMatchObject({ lastDone: addMonths(t, -1), nextDue: addMonths(t, 2) });
    expect(changeRecord(job({ nextDue: '2030-01-01' }), id, rec(addMonths(t, -1)))).toMatchObject({ nextDue: '2030-01-01' });
  });
  it('taking one out keeps the due date', () => {
    expect(removeRecord(job(), `on-${addMonths(t, -2)}`)).toEqual({ history: [], lastDone: null, nextDue: addMonths(t, 1) });
  });
});
