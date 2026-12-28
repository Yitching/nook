/** A unit a repeat can be counted in; size is in days for chores and months for upkeep. */
export type RepeatUnit = { one: string; many: string; size: number };

// Biggest first, so 14 days reads as 2 weeks. The limits match firebase/firestore.rules.
export const CHORE_REPEAT = { units: [{ one: 'week', many: 'weeks', size: 7 }, { one: 'day', many: 'days', size: 1 }], max: 365 };
export const UPKEEP_REPEAT = { units: [{ one: 'year', many: 'years', size: 12 }, { one: 'month', many: 'months', size: 1 }], max: 120 };

/** 21 days → 3 weeks; 10 days → 10 days. */
export function splitRepeat(value: number, units: RepeatUnit[]): { count: number; unit: RepeatUnit } {
  const unit = units.find((u) => value % u.size === 0) ?? units[units.length - 1];
  return { count: value / unit.size, unit };
}

/** What someone typed as a number of days or months, or undefined if it isn't a whole number in range. */
export function readRepeat(text: string, unit: RepeatUnit, max: number): number | undefined {
  if (!/^\s*\d{1,4}\s*$/.test(text)) return undefined;
  const value = Number(text) * unit.size;
  return value >= 1 && value <= max ? value : undefined;
}
