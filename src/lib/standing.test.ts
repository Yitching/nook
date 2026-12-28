import { expect, test } from 'vitest';
import { standing } from './progress';

const board = (...list: [string, number][]) => list.map(([name, points]) => ({ userId: name, name, points })).sort((a, b) => b.points - a.points);

test('says how you’re doing against the others', () => {
  expect(standing(board(['You', 30], ['Mum', 20], ['Dad', 5]), 'You')).toBe('You’re in the lead, 10 ahead of Mum.');
  expect(standing(board(['You', 5], ['Mum', 20], ['Dad', 25]), 'You')).toBe('Dad is ahead by 20.');
  expect(standing(board(['You', 20], ['Mum', 20]), 'You')).toBe('Level with Mum this month.');
  expect(standing(board(['You', 0], ['Mum', 0]), 'You')).toBe('Tick off a chore to earn the first ones.');
  expect(standing(board(['You', 0]), 'You')).toBe('Earned this month.');
});
