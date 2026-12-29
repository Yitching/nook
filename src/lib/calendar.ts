import type { Bill, Chore, HomeSnapshot, Upkeep } from '../data/types';
import { nextBillDue } from './bills';
import { addMonths, type DateOnly } from './dates';
import { addGap, savedGap, type Gap } from './repeat';

export type CalendarEntry = {
  kind: 'chore' | 'upkeep' | 'warranty' | 'bill';
  id: string;
  /** A later repeat. It moves if the one before is done early or late. */
  expected: boolean;
  /** Comes round every day, so it gets a lighter mark. */
  daily: boolean;
};

/**
 * What falls on each day of the month `month` is in. Anything overdue is on
 * today, where it still needs doing, and its repeats count on from there.
 * Bills repeat from the date they were due, however late they're paid.
 */
export function monthEntries(chores: Chore[], upkeep: Upkeep[], month: DateOnly, on: DateOnly, bills: Bill[] = []): Map<DateOnly, CalendarEntry[]> {
  const start = `${month.slice(0, 8)}01`;
  const end = addMonths(start, 1);
  const days = new Map<DateOnly, CalendarEntry[]>();
  const put = (day: DateOnly, entry: CalendarEntry) => {
    if (day >= start && day < end) days.set(day, [...(days.get(day) ?? []), entry]);
  };
  const putAll = (kind: 'chore' | 'upkeep', id: string, nextDue: DateOnly, gap: Gap | null) => {
    const daily = gap?.in === 'days' && gap.n === 1;
    let day = nextDue < on ? on : nextDue;
    put(day, { kind, id, expected: false, daily });
    while (gap && (day = addGap(day, gap)) < end) put(day, { kind, id, expected: true, daily });
  };
  for (const c of chores) if (c.nextDue) putAll('chore', c.id, c.nextDue, c.repeatEveryDays ? { n: c.repeatEveryDays, in: 'days' } : null);
  for (const u of upkeep) {
    if (!u.nextDue) continue;
    if (u.kind === 'warranty') put(u.nextDue, { kind: 'warranty', id: u.id, expected: false, daily: false });
    else putAll('upkeep', u.id, u.nextDue, savedGap(u));
  }
  for (const b of bills) {
    if (!b.nextDue) continue;
    put(b.nextDue < on ? on : b.nextDue, { kind: 'bill', id: b.id, expected: false, daily: false });
    let day = nextBillDue(b.nextDue, b, b.dueDay);
    while (day && day < end) {
      if (day > on) put(day, { kind: 'bill', id: b.id, expected: true, daily: false });
      day = nextBillDue(day, b, b.dueDay);
    }
  }
  return days;
}

/** Something that was done on a day that's gone by. recordId is set for upkeep, and is the payment for a bill. */
export type DoneEntry = { key: string; kind: 'chore' | 'upkeep' | 'bill'; id: string; by: string | null; recordId?: string };

/** What was done on each day of the month `month` is in, and by whom. */
export function monthDone(snapshot: Pick<HomeSnapshot, 'completions' | 'upkeep' | 'expenses'>, month: DateOnly): Map<DateOnly, DoneEntry[]> {
  const days = new Map<DateOnly, DoneEntry[]>();
  const put = (day: DateOnly, entry: DoneEntry) => {
    if (day.slice(0, 7) === month.slice(0, 7)) days.set(day, [...(days.get(day) ?? []), entry]);
  };
  for (const d of snapshot.completions) put(d.completedOn, { key: d.id, kind: 'chore', id: d.choreId, by: d.userId });
  for (const u of snapshot.upkeep) for (const r of u.history) put(r.doneOn, { key: `${u.id}-${r.id}`, kind: 'upkeep', id: u.id, by: r.by, recordId: r.id });
  for (const e of snapshot.expenses) if (e.billId) put(e.paidOn, { key: `paid-${e.id}`, kind: 'bill', id: e.billId, by: e.paidBy, recordId: e.id });
  return days;
}
