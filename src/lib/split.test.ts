import { describe, expect, it } from 'vitest';
import { balances, canPayBack, cleanSplit, debts, shares } from './split';

const spent = (amountCents: number, paidBy: string, splitWith: string[] | null) => ({ amountCents, paidBy, splitWith });

describe('sharing a cost', () => {
  it('loses no cents, whatever the order', () => {
    expect([...shares(1000, ['sam', 'jo', 'ann'])]).toEqual([['ann', 334], ['jo', 333], ['sam', 333]]);
    expect([...shares(1, ['b', 'a'])]).toEqual([['a', 1], ['b', 0]]);
    for (const n of [1, 7, 99, 240001]) expect([...shares(n, ['a', 'b', 'c', 'd', 'e', 'f', 'g']).values()].reduce((x, y) => x + y)).toBe(n);
  });
  it('isn’t split when only the payer is in it', () => {
    expect(cleanSplit(['jo'], 'jo')).toBeNull();
    expect(cleanSplit([], 'jo')).toBeNull();
    expect(cleanSplit(['sam'], 'jo')).toEqual(['sam']);
    expect(cleanSplit(['sam', 'jo', 'sam'], 'jo')).toEqual(['jo', 'sam']);
  });
});

describe('who owes whom', () => {
  it('works out Jo and Sam', () => {
    // Rent $2,400 and groceries $62.30 from Jo; IKEA $159 and dinner $48.50 from Sam.
    const net = balances([spent(240000, 'jo', ['jo', 'sam']), spent(6230, 'jo', ['jo', 'sam']), spent(15900, 'sam', ['jo', 'sam']), spent(4850, 'sam', ['jo', 'sam'])], []);
    expect(debts(net)).toEqual([{ from: 'sam', to: 'jo', cents: 112740 }]);
    expect(debts(balances([spent(240000, 'jo', ['jo', 'sam'])], [{ from: 'sam', to: 'jo', amountCents: 100000 }]))).toEqual([{ from: 'sam', to: 'jo', cents: 20000 }]);
  });
  it('leaves out what isn’t split, and comes to nothing once paid back', () => {
    expect(balances([spent(5000, 'jo', null)], []).size).toBe(0);
    expect(balances([spent(5001, 'jo', ['sam', 'jo'])], [{ from: 'sam', to: 'jo', amountCents: 2500 }]).size).toBe(0);
  });
  it('makes everyone square with few payments', () => {
    const net = balances([spent(9000, 'mum', ['mum', 'dad', 'me']), spent(3000, 'dad', ['dad', 'me'])], []);
    const pay = debts(net);
    expect(pay).toEqual([{ from: 'me', to: 'mum', cents: 4500 }, { from: 'dad', to: 'mum', cents: 1500 }]);
    expect(balances([spent(9000, 'mum', ['mum', 'dad', 'me']), spent(3000, 'dad', ['dad', 'me'])], pay.map((d) => ({ ...d, amountCents: d.cents }))).size).toBe(0);
  });
  it('won’t take back more than is owed', () => {
    const net = new Map([['jo', 500], ['sam', -500]]);
    expect(canPayBack(net, { from: 'sam', to: 'jo', amountCents: 500 })).toBe(true);
    expect(canPayBack(net, { from: 'sam', to: 'jo', amountCents: 501 })).toBe(false);
    expect(canPayBack(net, { from: 'jo', to: 'sam', amountCents: 1 })).toBe(false);
    expect(canPayBack(new Map(), { from: 'sam', to: 'jo', amountCents: 1 })).toBe(false);
  });
});
