import type { Bill, Expense } from '../data/types';
import { addDays, addMonths, daysBetween, type DateOnly } from './dates';
import { formatMoney } from './money';
import { daysAhead, type SavedRepeat } from './repeat';

/** How far ahead a bill shows on Today. */
export const BILL_WINDOW = 7;

const dayOf = (d: DateOnly) => Number(d.slice(8, 10));

/**
 * The due date after `due`. Counted from the due date, not from when it was
 * paid, so paying early or late doesn't shift it. `dueDay` keeps a bill due on
 * the 31st from sticking at the 28th after February.
 */
export function nextBillDue(due: DateOnly, { repeatEveryMonths, repeatEveryDays }: SavedRepeat, dueDay: number = dayOf(due)): DateOnly | null {
  if (repeatEveryDays) return addDays(due, repeatEveryDays);
  if (!repeatEveryMonths) return null;
  const firstOfMonth = addMonths(`${due.slice(0, 8)}01`, repeatEveryMonths);
  const lastDay = new Date(Number(firstOfMonth.slice(0, 4)), Number(firstOfMonth.slice(5, 7)), 0).getDate();
  return `${firstOfMonth.slice(0, 8)}${String(Math.min(dueDay, lastDay)).padStart(2, '0')}`;
}

/** The day of the month to aim for after editing a bill: only a new date changes it, or having been counted in days. */
export function dueDayFor(nextDue: DateOnly | null, before?: { nextDue: DateOnly | null; dueDay: number; repeatEveryDays?: number | null }): number {
  if (!nextDue || (before && before.nextDue === nextDue && !before.repeatEveryDays)) return before?.dueDay ?? 1;
  return dayOf(nextDue);
}

export function billDueLabel(days: number): string {
  if (days < 0) return days === -1 ? '1 day overdue' : `${-days} days overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days} days`;
}

/** Bills due within a week, or overdue, soonest first. */
export function billsDueSoon(bills: Bill[], on: DateOnly): { bill: Bill; days: number }[] {
  return bills
    .filter((b) => b.nextDue !== null)
    .map((bill) => ({ bill, days: daysBetween(on, bill.nextDue!) }))
    .filter(({ bill, days }) => days <= daysAhead(BILL_WINDOW, bill))
    .sort((a, b) => a.days - b.days);
}

/** One month's spending (month as YYYY-MM), in total and per person, biggest first. */
export function monthSpending(expenses: Expense[], month: string) {
  const list = expenses.filter((e) => e.paidOn.startsWith(month)).sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  const per = new Map<string, number>();
  for (const e of list) per.set(e.paidBy, (per.get(e.paidBy) ?? 0) + e.amountCents);
  return {
    list,
    total: list.reduce((sum, e) => sum + e.amountCents, 0),
    people: [...per].map(([userId, cents]) => ({ userId, cents })).sort((a, b) => b.cents - a.cents),
  };
}

export function billAmountLabel(bill: { amountCents: number | null }): string {
  return bill.amountCents === null ? 'Amount varies' : formatMoney(bill.amountCents);
}
