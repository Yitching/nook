import { expect, it } from 'vitest';
import type { Item } from '../data/types';
import { haveAlready, sameKey } from './have';

const on = '2026-12-29';
const item = (name: string, extra: Partial<Item> = {}) => ({ name, status: 'active', quantity: null, expiryDate: null, openedOn: null, daysGoodAfterOpening: null, ...extra }) as Item;

it('treats one and many as the same thing', () => {
  expect(sameKey(' Tomatoes ')).toBe(sameKey('tomato'));
  expect(sameKey('Eggs')).toBe(sameKey('egg'));
  expect(sameKey('Berries')).toBe(sameKey('berry'));
  expect(sameKey('Swiss')).toBe('swiss');
  expect(sameKey('Milk')).not.toBe(sameKey('Oat milk'));
});

it('says what’s in Stock and when the first goes off', () => {
  const stock = [item('Milk', { expiryDate: '2027-01-05' }), item('milk', { expiryDate: '2026-12-31' }), item('Milk', { expiryDate: '2026-12-20' }), item('Milk', { status: 'used' })];
  expect(haveAlready('Milk', stock, on)).toBe('You already have 2, next use by Thu 31 Dec');
  expect(haveAlready('panadol', [item('Panadol', { expiryDate: '2028-02-01' })], on)).toBe('You already have 1, use by 1 Feb 2028');
  expect(haveAlready('Rice', [item('Rice', { quantity: '5 kg' })], on)).toBe('You already have 5 kg');
  expect(haveAlready('egg', [item('Eggs', { quantity: '10' }), item('Eggs', { quantity: '6' })], on)).toBe('You already have 16');
});

it('says nothing for new things, or when the only one is past its date', () => {
  expect(haveAlready('Milk', [item('Milk', { expiryDate: '2026-12-20' })], on)).toBeNull();
  expect(haveAlready('Milk', [item('Oat milk')], on)).toBeNull();
  expect(haveAlready(' ', [item(' ')], on)).toBeNull();
});
