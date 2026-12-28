import type { Chore, Upkeep } from '../data/types';
import { addMonths, type DateOnly } from './dates';
import { addGap, savedGap, type Gap } from './repeat';

export type CalendarEntry = {
  kind: 'chore' | 'upkeep' | 'warranty';
  id: string;
  /** A later repeat. It moves if the one before is done early or late. */
  expected: boolean;
  /** Comes round every day, so it isn't worth a mark on every day. */
  daily: boolean;
};

/**
 * What falls on each day of the month `month` is in. Anything overdue is on
 * today, where it still needs doing, and its repeats count on from there.
 */
export function monthEntries(chores: Chore[], upkeep: Upkeep[], month: DateOnly, on: DateOnly): Map<DateOnly, CalendarEntry[]> {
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
  return days;
}
