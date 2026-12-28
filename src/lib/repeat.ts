import { addDays, addMonths, type DateOnly } from './dates';

/** How often something comes round: every so many days, or months. null = once. */
export type Gap = { n: number; in: 'days' | 'months' };
/** How a gap is saved on upkeep and bills. At most one of the two is set. */
export type SavedRepeat = { repeatEveryMonths: number | null; repeatEveryDays?: number | null };

/** A unit a repeat can be counted in; size is how many days or months it is. */
export type RepeatUnit = { one: string; many: string; size: number; in: Gap['in'] };

// Biggest first, so 14 days reads as 2 weeks.
export const DAY_UNITS: RepeatUnit[] = [{ one: 'week', many: 'weeks', size: 7, in: 'days' }, { one: 'day', many: 'days', size: 1, in: 'days' }];
export const ALL_UNITS: RepeatUnit[] = [{ one: 'year', many: 'years', size: 12, in: 'months' }, { one: 'month', many: 'months', size: 1, in: 'months' }, ...DAY_UNITS];
/** The longest gap. These match firebase/firestore.rules. */
export const REPEAT_MAX: Record<Gap['in'], number> = { days: 365, months: 120 };

/** 21 days → 3 weeks; 10 days → 10 days. */
export function splitRepeat(gap: Gap, units: RepeatUnit[]): { count: number; unit: RepeatUnit } {
  const same = units.filter((u) => u.in === gap.in);
  const unit = same.find((u) => gap.n % u.size === 0) ?? same[same.length - 1];
  return { count: gap.n / unit.size, unit };
}

/** What someone typed as a gap, or undefined if it isn't a whole number in range. */
export function readRepeat(text: string, unit: RepeatUnit): Gap | undefined {
  if (!/^\s*\d{1,4}\s*$/.test(text)) return undefined;
  const n = Number(text) * unit.size;
  return n >= 1 && n <= REPEAT_MAX[unit.in] ? { n, in: unit.in } : undefined;
}

export function sameGap(a: Gap | null | undefined, b: Gap | null | undefined): boolean {
  return a && b ? a.n === b.n && a.in === b.in : a === b;
}

export function savedGap(r: SavedRepeat): Gap | null {
  if (r.repeatEveryDays) return { n: r.repeatEveryDays, in: 'days' };
  return r.repeatEveryMonths ? { n: r.repeatEveryMonths, in: 'months' } : null;
}

export function gapToSave(gap: Gap | null): Required<SavedRepeat> {
  return { repeatEveryMonths: gap?.in === 'months' ? gap.n : null, repeatEveryDays: gap?.in === 'days' ? gap.n : null };
}

export function addGap(date: DateOnly, gap: Gap): DateOnly {
  return gap.in === 'days' ? addDays(date, gap.n) : addMonths(date, gap.n);
}

/** "3 months", "2 weeks", or "month" for just one. */
function gapWords(gap: Gap): string {
  const { count, unit } = splitRepeat(gap, ALL_UNITS);
  return count === 1 ? unit.one : `${count} ${unit.many}`;
}

export function gapLabel(gap: Gap | null): string {
  return gap ? `Every ${gapWords(gap)}` : 'One-off';
}

/** "in a month", "in 2 weeks", "tomorrow". */
export function inGapLabel(gap: Gap): string {
  if (gap.in === 'days' && gap.n === 1) return 'tomorrow';
  const words = gapWords(gap);
  return /^\d/.test(words) ? `in ${words}` : `in a ${words}`;
}

/**
 * How many days ahead to show something. Things that come round every few days
 * wait until halfway, or they'd be back the moment they're done.
 */
export function daysAhead(usual: number, r: { repeatEveryDays?: number | null }): number {
  return r.repeatEveryDays ? Math.min(usual, Math.floor(r.repeatEveryDays / 2)) : usual;
}
