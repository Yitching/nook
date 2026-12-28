import { expect, test } from 'vitest';
import type { NewItem } from '../data/types';
import { asSeparate, countOf, separateByDefault } from './separate';

const milk: NewItem = { name: 'Milk', quantity: '2', locationId: 'fridge', expiryDate: '2027-01-10', openedOn: null, daysGoodAfterOpening: null, private: false };

test('counts things that can be tracked one by one', () => {
  expect(countOf('2')).toEqual({ count: 2, each: null });
  expect(countOf('x3')).toEqual({ count: 3, each: null });
  expect(countOf('2 packs')).toEqual({ count: 2, each: '1 pack' });
  expect(countOf('3 Loaves')).toEqual({ count: 3, each: '1 loaf' });
  for (const one of [null, '', '1', '5kg', '500 g', '1 bunch', '2 dozen', '30', 'a few']) expect(countOf(one)).toBeNull();
});

test('starts separate for milk, together for loose things', () => {
  expect(separateByDefault('Milk', '2')).toBe(true);
  expect(separateByDefault('Noodles', '2 packs')).toBe(true);
  expect(separateByDefault('Eggs', '10')).toBe(false);
  expect(separateByDefault('Onions', '3')).toBe(false);
  expect(separateByDefault('Milk', null)).toBe(false);
});

test('makes one entry each, with only the first open', () => {
  expect(asSeparate(milk)).toEqual([{ ...milk, quantity: null }, { ...milk, quantity: null }]);
  expect(asSeparate({ ...milk, quantity: '3 cartons', openedOn: '2026-12-28' }).map((i) => [i.quantity, i.openedOn])).toEqual([['1 carton', '2026-12-28'], ['1 carton', null], ['1 carton', null]]);
  expect(asSeparate({ ...milk, quantity: '5kg' })).toHaveLength(1);
});
