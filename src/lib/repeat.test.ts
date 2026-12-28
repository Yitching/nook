import { expect, test } from 'vitest';
import { repeatLabel } from './chores';
import { ALL_UNITS, daysAhead, gapLabel, gapToSave, inGapLabel, readRepeat, savedGap, splitRepeat, type Gap } from './repeat';

const [year, month, week, day] = ALL_UNITS;
const days = (n: number): Gap => ({ n, in: 'days' });
const months = (n: number): Gap => ({ n, in: 'months' });

test('shows a saved repeat in its biggest whole unit', () => {
  expect(splitRepeat(days(21), ALL_UNITS)).toEqual({ count: 3, unit: week });
  expect(splitRepeat(days(12), ALL_UNITS)).toEqual({ count: 12, unit: day });
  expect(splitRepeat(months(24), ALL_UNITS)).toEqual({ count: 2, unit: year });
  expect(splitRepeat(months(18), ALL_UNITS)).toEqual({ count: 18, unit: month });
});

test('reads typed repeats, within what the database allows', () => {
  expect(readRepeat(' 10 ', day)).toEqual(days(10));
  expect(readRepeat('3', week)).toEqual(days(21));
  expect(readRepeat('52', week)).toEqual(days(364));
  expect(readRepeat('10', year)).toEqual(months(120));
  for (const bad of ['', '0', '-1', '1.5', 'two', '366']) expect(readRepeat(bad, day)).toBeUndefined();
  expect(readRepeat('53', week)).toBeUndefined();
  expect(readRepeat('11', year)).toBeUndefined();
});

test('saves days or months, never both, and reads them back', () => {
  for (const gap of [days(10), months(3), null]) expect(savedGap(gapToSave(gap))).toEqual(gap);
  expect(gapToSave(days(10))).toEqual({ repeatEveryMonths: null, repeatEveryDays: 10 });
  expect(savedGap({ repeatEveryMonths: 6 })).toEqual(months(6));
});

test('repeats read naturally', () => {
  expect(repeatLabel(21)).toBe('Every 3 weeks');
  expect(repeatLabel(10)).toBe('Every 10 days');
  expect([days(1), days(10), days(14), months(1), months(3), months(12), months(24), null].map(gapLabel)).toEqual(['Every day', 'Every 10 days', 'Every 2 weeks', 'Every month', 'Every 3 months', 'Every year', 'Every 2 years', 'One-off']);
  expect([days(1), days(7), days(10), months(1), months(24)].map(inGapLabel)).toEqual(['tomorrow', 'in a week', 'in 10 days', 'in a month', 'in 2 years']);
});

test('short repeats give shorter notice', () => {
  expect([1, 3, 7, 60].map((repeatEveryDays) => daysAhead(3, { repeatEveryDays }))).toEqual([0, 1, 3, 3]);
  expect(daysAhead(14, {})).toBe(14);
});
