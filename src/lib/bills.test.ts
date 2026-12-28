import { describe, expect, it } from 'vitest';
import type { Expense } from '../data/types';
import { billsDueSoon, dueDayFor, monthSpending, nextBillDue } from './bills';
import { formatMoney, parseMoney } from './money';

describe('money', () => {
  it('reads what people type', () => {
    expect(parseMoney('49.90')).toBe(4990);
    expect(parseMoney(' $49.9 ')).toBe(4990);
    expect(parseMoney('1,200')).toBe(120000);
    expect(parseMoney('19.99')).toBe(1999);
    for (const bad of ['', '0', '-5', '1.234', '12,34', 'ten', '1000001']) expect(parseMoney(bad)).toBeNull();
  });
  it('shows it back', () => {
    expect(formatMoney(4990)).toBe('$49.90');
    expect(formatMoney(120000)).toBe('$1,200');
    expect(formatMoney(123456789)).toBe('$1,234,567.89');
    expect(formatMoney(0)).toBe('$0');
  });
});

describe('bills', () => {
  it('moves on from the due date, whatever day it was paid', () => {
    expect(nextBillDue('2026-12-15', { repeatEveryMonths: 1 })).toBe('2027-01-15');
    expect(nextBillDue('2026-12-15', { repeatEveryMonths: 12 })).toBe('2027-12-15');
    expect(nextBillDue('2026-12-15', { repeatEveryMonths: null })).toBeNull();
  });
  it('counts days and weeks from the due date too', () => {
    expect(nextBillDue('2026-12-25', { repeatEveryMonths: null, repeatEveryDays: 14 }, 25)).toBe('2027-01-08');
    expect(dueDayFor('2027-01-08', { nextDue: '2027-01-08', dueDay: 25, repeatEveryDays: 14 })).toBe(8);
  });
  it('goes back to the 31st after a short month', () => {
    const feb = nextBillDue('2027-01-31', { repeatEveryMonths: 1 }, 31)!;
    expect(feb).toBe('2027-02-28');
    expect(nextBillDue(feb, { repeatEveryMonths: 1 }, 31)).toBe('2027-03-31');
  });
  it('keeps the day of the month unless the date is changed', () => {
    const before = { nextDue: '2027-02-28', dueDay: 31 };
    expect(dueDayFor('2027-02-28', before)).toBe(31);
    expect(dueDayFor('2027-03-05', before)).toBe(5);
    expect(dueDayFor('2027-03-05')).toBe(5);
  });
  it('lists what is overdue or due within a week', () => {
    const bill = (id: string, nextDue: string | null) => ({ id, homeId: 'h', title: id, amountCents: null, payerId: null, repeatEveryMonths: 1, nextDue, dueDay: 1 });
    const soon = billsDueSoon([bill('later', '2026-12-20'), bill('week', '2026-12-19'), bill('late', '2026-12-10'), bill('done', null)], '2026-12-12');
    expect(soon.map((s) => [s.bill.id, s.days])).toEqual([['late', -2], ['week', 7]]);
  });
  it('adds up a month per person', () => {
    const e = (paidBy: string, amountCents: number, paidOn: string): Expense => ({ id: paidOn + paidBy, homeId: 'h', billId: null, title: 'x', amountCents, paidBy, paidOn });
    const m = monthSpending([e('a', 1000, '2026-12-01'), e('b', 2550, '2026-12-05'), e('a', 500, '2026-12-09'), e('a', 9900, '2026-11-30')], '2026-12');
    expect(m.total).toBe(4050);
    expect(m.people).toEqual([{ userId: 'b', cents: 2550 }, { userId: 'a', cents: 1500 }]);
    expect(m.list[0].paidOn).toBe('2026-12-09');
  });
});
