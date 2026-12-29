import type { Bill, Expense, Upkeep } from '../data/types';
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

/** The latest payment recorded for a bill. Only this month's and last month's are loaded. */
export function lastPayment(expenses: Expense[], billId: string): Expense | null {
  return expenses.filter((e) => e.billId === billId).sort((a, b) => b.paidOn.localeCompare(a.paidOn))[0] ?? null;
}

/** Paid lately with the next one a good way off, so paying again is probably a mistake. */
export function alreadyPaid(bill: Bill, last: Expense | null, on: DateOnly): boolean {
  if (!last || !bill.nextDue) return false;
  const until = daysBetween(on, bill.nextDue);
  return until > daysAhead(3, bill) && daysBetween(last.paidOn, on) < until;
}

/** Something the home spent money on: an expense, a paid bill, or upkeep that cost something. */
export type Spent = {
  key: string;
  kind: 'expense' | 'bill' | 'upkeep';
  title: string;
  amountCents: number;
  paidBy: string | null;
  paidOn: DateOnly;
  /** The expense, or the upkeep job and which time it was done. */
  id: string;
  recordId?: string;
};

/** One month's spending (month as YYYY-MM), in total and per person, biggest first. */
export function monthSpending(expenses: Expense[], month: string, upkeep: Upkeep[] = []) {
  const list: Spent[] = [
    ...expenses.map((e): Spent => ({ key: e.id, kind: e.billId ? 'bill' : 'expense', title: e.title, amountCents: e.amountCents, paidBy: e.paidBy, paidOn: e.paidOn, id: e.id })),
    ...upkeep.flatMap((u) =>
      u.history.flatMap((r): Spent[] =>
        r.costCents && !r.leaveOut ? [{ key: `${u.id}-${r.id}`, kind: 'upkeep', title: u.title, amountCents: r.costCents, paidBy: r.by, paidOn: r.doneOn, id: u.id, recordId: r.id }] : [],
      ),
    ),
  ]
    .filter((e) => e.paidOn.startsWith(month))
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  const per = new Map<string | null, number>();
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
