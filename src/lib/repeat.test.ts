import { expect, test } from 'vitest';
import { repeatLabel } from './chores';
import { CHORE_REPEAT, readRepeat, splitRepeat, UPKEEP_REPEAT } from './repeat';
import { repeatMonthsLabel } from './upkeep';

const [week, day] = CHORE_REPEAT.units;
const [year, month] = UPKEEP_REPEAT.units;

test('shows a saved repeat in its biggest whole unit', () => {
  expect(splitRepeat(21, CHORE_REPEAT.units)).toEqual({ count: 3, unit: week });
  expect(splitRepeat(10, CHORE_REPEAT.units)).toEqual({ count: 10, unit: day });
  expect(splitRepeat(24, UPKEEP_REPEAT.units)).toEqual({ count: 2, unit: year });
  expect(splitRepeat(18, UPKEEP_REPEAT.units)).toEqual({ count: 18, unit: month });
});

test('reads typed repeats, within what the database allows', () => {
  expect(readRepeat(' 10 ', day, 365)).toBe(10);
  expect(readRepeat('3', week, 365)).toBe(21);
  expect(readRepeat('52', week, 365)).toBe(364);
  expect(readRepeat('10', year, 120)).toBe(120);
  for (const bad of ['', '0', '-1', '1.5', 'two', '366']) expect(readRepeat(bad, day, 365)).toBeUndefined();
  expect(readRepeat('53', week, 365)).toBeUndefined();
  expect(readRepeat('11', year, 120)).toBeUndefined();
});

test('custom repeats read naturally in lists', () => {
  expect(repeatLabel(21)).toBe('Every 3 weeks');
  expect(repeatLabel(10)).toBe('Every 10 days');
  expect(repeatMonthsLabel(24)).toBe('Every 2 years');
});
