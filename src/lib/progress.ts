import { addDays, type DateOnly } from './dates';

/**
 * Days in a row, ending today, with at least one thing done. If nothing is
 * done yet today, the streak still counts up to yesterday, so it doesn't
 * reset first thing in the morning.
 */
export function streak(activeDays: Iterable<DateOnly>, todayDate: DateOnly): number {
  const days = new Set(activeDays);
  let cursor = days.has(todayDate) ? todayDate : addDays(todayDate, -1);
  let count = 0;
  while (days.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/** Share of finished items that were used rather than binned, 0–100, or null with none. */
export function savedPercent(used: number, binned: number): number | null {
  const total = used + binned;
  return total === 0 ? null : Math.round((used / total) * 100);
}

export function monthStart(todayDate: DateOnly): DateOnly {
  return `${todayDate.slice(0, 7)}-01`;
}

export function pointsByPerson(
  completions: { userId: string; points: number; completedOn: DateOnly }[],
  since: DateOnly,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const c of completions) {
    if (c.completedOn < since) continue;
    totals.set(c.userId, (totals.get(c.userId) ?? 0) + c.points);
  }
  return totals;
}

/** How you're doing against the others, in a sentence. `board` has the most points first. */
export function standing(board: { userId: string; name: string; points: number }[], me: string): string {
  const mine = board.find((p) => p.userId === me)?.points ?? 0;
  const others = board.filter((p) => p.userId !== me);
  const best = others[0];
  if (!best) return 'Earned this month.';
  if (mine === 0 && best.points === 0) return 'Tick off a chore to earn the first ones.';
  if (mine > best.points) return `You’re in the lead, ${mine - best.points} ahead of ${best.name}.`;
  if (mine === best.points) return `Level with ${best.name} this month.`;
  return `${best.name} is ahead by ${best.points - mine}.`;
}
