import { daysBetween, type DateOnly } from './dates';
import { addGap, daysAhead, savedGap, type SavedRepeat } from './repeat';
import type { Upkeep } from '../data/types';

/** How soon upkeep shows up on Today: tasks two weeks ahead, warranties a month ahead. */
export const UPKEEP_TASK_WINDOW = 14;
export const WARRANTY_WINDOW = 30;

/** The next due date after doing a task on `doneOn`; null for a one-off. */
export function nextUpkeepDue(repeat: SavedRepeat, doneOn: DateOnly): DateOnly | null {
  const gap = savedGap(repeat);
  return gap && addGap(doneOn, gap);
}

/** Upkeep worth showing now: tasks due within two weeks (or overdue), warranties ending within a month. */
export function upkeepDueSoon(upkeep: Upkeep[], on: DateOnly): { upkeep: Upkeep; days: number }[] {
  return upkeep
    .filter((u) => u.nextDue !== null)
    .map((u) => ({ upkeep: u, days: daysBetween(on, u.nextDue!) }))
    .filter(({ upkeep: u, days }) =>
      u.kind === 'warranty' ? days >= 0 && days <= WARRANTY_WINDOW : days <= daysAhead(UPKEEP_TASK_WINDOW, u),
    )
    .sort((a, b) => a.days - b.days);
}

export function upkeepDueLabel(u: Upkeep, days: number): string {
  if (u.kind === 'warranty') {
    if (days === 0) return 'Warranty ends today';
    if (days === 1) return 'Warranty ends tomorrow';
    if (days < 60) return `Warranty ends in ${days} days`;
    if (days < 700) return `Warranty ends in ${Math.round(days / 30.4)} months`;
    return `Warranty ends in ${Math.round(days / 365)} years`;
  }
  if (days < 0) return days === -1 ? '1 day overdue' : `${-days} days overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days < 60) return `Due in ${days} days`;
  return `Due in ${Math.round(days / 30.4)} months`;
}
