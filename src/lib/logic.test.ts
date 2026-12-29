import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysBetween, monthGrid, parseUserDate } from './dates';
import { readAmount, readList } from './shopping';
import { guessPlace } from './putAway';
import { nextUpkeepDue, upkeepDueLabel, upkeepDueSoon } from './upkeep';
import type { Location, Upkeep } from '../data/types';
import { bucket, daysLabel, daysLeft, urgency, expiryDate, expiryReason, useBySentence } from './expiry';
import { monthStart, pointsByPerson, savedPercent, streak } from './progress';
import { resolveFun, THEMES } from '../theme/tokens';

const TODAY = '2026-12-12';

describe('dates', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('lays a month out in weeks from Monday', () => {
    const feb = monthGrid('2027-02-14'); // 1 Feb 2027 is a Monday
    expect(feb).toHaveLength(4);
    expect(feb[0][0]).toBe('2027-02-01');
    const aug = monthGrid('2027-08-31'); // 1 Aug 2027 is a Sunday
    expect(aug).toHaveLength(6);
    expect(aug[0]).toEqual([null, null, null, null, null, null, '2027-08-01']);
    expect(aug[5].slice(0, 3)).toEqual(['2027-08-30', '2027-08-31', null]);
  });
  it('counts days between dates', () => {
    expect(daysBetween('2026-12-12', '2026-12-15')).toBe(3);
    expect(daysBetween('2026-12-12', '2026-12-10')).toBe(-2);
  });
  it('reads the date formats people type', () => {
    expect(parseUserDate('30 Jun 2028')).toBe('2028-06-30');
    expect(parseUserDate('30 june 28')).toBe('2028-06-30');
    expect(parseUserDate('3/7/2027')).toBe('2027-07-03');
    expect(parseUserDate('2027-07-03')).toBe('2027-07-03');
    expect(parseUserDate('31 Feb 2027')).toBeNull();
    expect(parseUserDate('soon')).toBeNull();
  });
  it.each([
    ['2 jan', '2027-01-02'], ['2/1', '2027-01-02'], ['12 Dec', '2026-12-12'], ['Dec 25', '2026-12-25'], ['2nd Jan 2027', '2027-01-02'],
    ['020127', '2027-01-02'], ['02012027', '2027-01-02'], ['Jan 2027', '2027-01-31'], ['2/2028', '2028-02-29'], ['Sat 2 Jan', '2027-01-02'],
    ['5 days', '2026-12-17'], ['in 2 weeks', '2026-12-26'], ['a month', '2027-01-12'], ['1 year', '2027-12-12'], ['Tomorrow', '2026-12-13'],
    ['29 Feb', '2028-02-29'],
  ])('reads “%s” as a date still to come', (typed, date) => {
    expect(parseUserDate(typed, { on: TODAY })).toBe(date);
  });
  it.each([['2 jan', '2026-01-02'], ['12 dec', '2026-12-12'], ['20 Dec', '2025-12-20'], ['yesterday', '2026-12-11'], ['3 days ago', '2026-12-09'], ['1 week', '2026-12-05']])(
    'reads “%s” as a date gone by', (typed, date) => {
      expect(parseUserDate(typed, { on: TODAY, past: true })).toBe(date);
    });
  it.each(['32 Jan', '2/13', 'Foo 2027', '13/2027', '5', 'xyz 3', '31/4'])('does not guess at “%s”', (typed) => {
    expect(parseUserDate(typed, { on: TODAY })).toBeNull();
  });
});

describe('shopping list typing', () => {
  it('splits on commas and new lines, and drops repeats', () => {
    expect(readList('Rice, Onions 3\nMilk x2, rice,')).toEqual([
      { name: 'Rice', quantity: null }, { name: 'Onions', quantity: '3' }, { name: 'Milk', quantity: '2' },
    ]);
  });
  it.each([
    ['rice 5kg', 'rice', '5kg'], ['eggs 30', 'eggs', '30'], ['Eggs x10', 'Eggs', '10'], ['2x milk', 'milk', '2'], ['2 milk', 'milk', '2'], ['Milk 2', 'Milk', '2'],
    ['1 bunch kangkong', 'kangkong', '1 bunch'], ['500g mince', 'mince', '500g'], ['2 packs of noodles', 'noodles', '2 packs'], ['toilet paper 10 rolls', 'toilet paper', '10 rolls'],
  ])('reads an amount in “%s”', (typed, name, quantity) => {
    expect(readAmount(typed)).toEqual({ name, quantity });
  });
  it.each(['Sunscreen SPF 50', 'Milo 3 in 1', '3 in 1 coffee', 'Omega 3', 'Heinz 57', '50 plus', '100 Plus', '7 Up', '3 layer pork', '5 spice', 'Vitamin B12', 'WD40', 'A4 paper', 'Coke Zero', 'Size 4 nappies', '3-in-1 coffee'])(
    'keeps “%s” whole', (typed) => {
      expect(readAmount(typed)).toEqual({ name: typed, quantity: null });
    });
  it('reads sizes, and leaves typed quantities alone', () => {
    expect(readList('Coke 1.5L, rice 5kg, Eggs 1 dozen, Vitamin B12')).toEqual([
      { name: 'Coke', quantity: '1.5L' }, { name: 'rice', quantity: '5kg' }, { name: 'Eggs', quantity: '1 dozen' }, { name: 'Vitamin B12', quantity: null },
    ]);
    expect(readList('Eggs', '10')).toEqual([{ name: 'Eggs', quantity: '10' }]);
    expect(readList(' , ')).toEqual([]);
    expect(readList('2 milk, 3 in 1 coffee, 7 up')).toEqual([{ name: 'milk', quantity: '2' }, { name: '3 in 1 coffee', quantity: null }, { name: '7 up', quantity: null }]);
  });
});

describe('putting shopping away', () => {
  const places: Location[] = (['fridge', 'freezer', 'pantry', 'bathroom'] as const).map((kind) => ({ id: kind, name: kind, kind }));
  it('guesses where things go, and what isn’t worth tracking', () => {
    const go = (name: string) => guessPlace(name, [], places);
    expect(go('Milk')).toEqual({ keep: true, locationId: 'fridge' });
    expect(go('Frozen peas').locationId).toBe('freezer');
    expect(go('Basmati rice').locationId).toBe('pantry');
    expect(go('Toothpaste').locationId).toBe('bathroom');
    expect(go('Dish soap').keep).toBe(false);
    expect(guessPlace('Milk', [], [])).toEqual({ keep: true, locationId: null });
  });
});

describe('use-by date', () => {
  it('uses the printed date when nothing is opened', () => {
    const item = { expiryDate: '2028-06-30', openedOn: null, daysGoodAfterOpening: 365 };
    expect(expiryDate(item)).toBe('2028-06-30');
    expect(expiryReason(item)).toBe('printed');
  });
  it('uses the shelf life after opening when it comes first', () => {
    const item = { expiryDate: '2028-06-30', openedOn: '2026-06-10', daysGoodAfterOpening: 365 };
    expect(expiryDate(item)).toBe('2027-06-10');
    expect(expiryReason(item)).toBe('opened');
    expect(useBySentence(item)).toContain('10 Jun 2027');
  });
  it('keeps the printed date when it comes before the opened shelf life', () => {
    const item = { expiryDate: '2026-12-14', openedOn: '2026-12-10', daysGoodAfterOpening: 7 };
    expect(expiryDate(item)).toBe('2026-12-14');
    expect(expiryReason(item)).toBe('printed');
  });
  it('works with only an opened date', () => {
    const item = { expiryDate: null, openedOn: '2026-11-20', daysGoodAfterOpening: 28 };
    expect(expiryDate(item)).toBe('2026-12-18');
    expect(daysLeft(item, TODAY)).toBe(6);
  });
  it('has no date when nothing is known', () => {
    const item = { expiryDate: null, openedOn: '2026-11-20', daysGoodAfterOpening: null };
    expect(expiryDate(item)).toBeNull();
    expect(bucket(daysLeft(item, TODAY))).toBe('undated');
  });
});

describe('urgency, buckets and labels', () => {
  it('sorts items into the Stock groups', () => {
    expect(bucket(-1)).toBe('expired');
    expect(bucket(0)).toBe('soon');
    expect(bucket(7)).toBe('soon');
    expect(bucket(8)).toBe('later');
  });
  it('picks the face and chip colour', () => {
    expect(urgency(-3)).toBe('hot');
    expect(urgency(0)).toBe('hot');
    expect(urgency(1)).toBe('warm');
    expect(urgency(30)).toBe('ok');
    expect(urgency(null)).toBe('none');
  });
  it('writes short chip labels', () => {
    expect(daysLabel(-1, '2026-12-11')).toBe('Yesterday');
    expect(daysLabel(0, TODAY)).toBe('Today');
    expect(daysLabel(1, '2026-12-13')).toBe('Tomorrow');
    expect(daysLabel(6, '2026-12-18')).toBe('6 days');
    expect(daysLabel(14, '2026-12-26')).toBe('2 weeks');
    expect(daysLabel(150, '2027-05-11')).toBe('5 months');
    expect(daysLabel(320, '2027-10-28')).toBe('Oct 2027');
  });
});

describe('progress', () => {
  it('counts a streak up to today', () => {
    expect(streak(['2026-12-12', '2026-12-11', '2026-12-10', '2026-12-08'], TODAY)).toBe(3);
  });
  it("keeps yesterday's streak alive before anything is done today", () => {
    expect(streak(['2026-12-11', '2026-12-10'], TODAY)).toBe(2);
  });
  it('is zero after a missed day', () => {
    expect(streak(['2026-12-10'], TODAY)).toBe(0);
  });
  it('works out the saved-from-the-bin share', () => {
    expect(savedPercent(14, 2)).toBe(88);
    expect(savedPercent(0, 0)).toBeNull();
  });
  it('adds up chore points for this month only', () => {
    const totals = pointsByPerson(
      [
        { userId: 'mum', points: 10, completedOn: '2026-12-02' },
        { userId: 'mum', points: 15, completedOn: '2026-12-11' },
        { userId: 'dad', points: 10, completedOn: '2026-11-30' },
      ],
      monthStart(TODAY),
    );
    expect(totals.get('mum')).toBe(25);
    expect(totals.get('dad')).toBeUndefined();
  });
});

describe('themes', () => {
  it('turns fun extras off by default only for the minimal theme', () => {
    expect(resolveFun(THEMES.minimal, null)).toBe(false);
    expect(resolveFun(THEMES.sunny, null)).toBe(true);
    expect(resolveFun(THEMES.soda, undefined)).toBe(true);
  });
  it("lets a person's own choice win", () => {
    expect(resolveFun(THEMES.minimal, true)).toBe(true);
    expect(resolveFun(THEMES.sunny, false)).toBe(false);
  });
});

describe('upkeep', () => {
  const job = (over: Partial<Upkeep>): Upkeep => ({
    id: 'u', homeId: 'h', title: 'Job', kind: 'task', repeatEveryMonths: null, nextDue: null, lastDone: null, notes: null, history: [], ...over,
  });

  it('adds months, keeping to the end of short months', () => {
    expect(addMonths('2026-12-15', 3)).toBe('2027-03-15');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-12-15', -12)).toBe('2025-12-15');
  });

  it('moves repeating jobs on and finishes one-offs', () => {
    expect(nextUpkeepDue({ repeatEveryMonths: 6 }, TODAY)).toBe('2027-06-12');
    expect(nextUpkeepDue({ repeatEveryMonths: null }, TODAY)).toBeNull();
    expect(nextUpkeepDue({ repeatEveryMonths: null, repeatEveryDays: 10 }, TODAY)).toBe(addDays(TODAY, 10));
  });

  it('waits before showing jobs that come round every few days', () => {
    const every = (repeatEveryDays: number, inDays: number) => upkeepDueSoon([job({ repeatEveryDays, nextDue: addDays(TODAY, inDays) })], TODAY).length;
    expect([every(10, 10), every(10, 6), every(10, 5), every(1, 1), every(1, 0), every(60, 14)]).toEqual([0, 0, 1, 0, 1, 1]);
  });

  it('shows tasks two weeks ahead and overdue, warranties a month ahead', () => {
    const list = [
      job({ id: 'late', nextDue: addDays(TODAY, -2) }),
      job({ id: 'soon', nextDue: addDays(TODAY, 10) }),
      job({ id: 'later', nextDue: addDays(TODAY, 20) }),
      job({ id: 'done', nextDue: null }),
      job({ id: 'warranty', kind: 'warranty', nextDue: addDays(TODAY, 25) }),
      job({ id: 'ended', kind: 'warranty', nextDue: addDays(TODAY, -1) }),
    ];
    expect(upkeepDueSoon(list, TODAY).map((d) => d.upkeep.id)).toEqual(['late', 'soon', 'warranty']);
    expect(upkeepDueLabel(list[0], -2)).toBe('2 days overdue');
    expect(upkeepDueLabel(list[4], 25)).toBe('Warranty ends in 25 days');
  });
});
