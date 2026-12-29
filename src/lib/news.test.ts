import { describe, expect, it } from 'vitest';
import type { HomeSnapshot } from '../data/types';
import { scaled } from '../theme/textSize';
import { latest, newsSince, newsSummary } from './news';

const home = (over: object): HomeSnapshot => ({ members: [], locations: [], items: [], chores: [{ id: 'mop', title: 'Mop' }], completions: [], listItems: [], upkeep: [], bills: [], expenses: [], settlements: [], openSplits: [], splitCosts: false, billsReady: true, ...over }) as unknown as HomeSnapshot;
const name = (id: string) => id[0].toUpperCase() + id.slice(1);
const did = (id: string, userId: string, at?: number) => ({ id, choreId: 'mop', userId, at });

describe('since you last looked', () => {
  const s = home({
    completions: [did('1', 'mum', 100), did('2', 'mum', 300), did('3', 'me', 400), did('old', 'dad')],
    expenses: [{ id: 'e', billId: 'b', title: 'Internet', amountCents: 4990, at: 250, addedBy: 'dad' }],
    listItems: [{ id: 'l', name: 'Eggs', at: 210, addedBy: 'dad', checked: true, checkedBy: 'mum', checkedAt: 260 }],
    items: [{ id: 'i', name: 'Ham', status: 'deleted', at: 220, addedBy: 'dad', finishedAt: 230, finishedBy: 'dad' }],
  });
  it('leaves out what you did, what you’ve seen, and what has no time', () => {
    expect(newsSince(s, 'me', 200).map((n) => `${n.by} ${n.kind}`)).toEqual(['mum chore', 'mum got', 'dad paid', 'dad list']);
    expect(newsSince(s, 'me', latest(s, 1000))).toEqual([]);
  });
  it('says the most useful things first, in one sentence', () => {
    expect(newsSummary(newsSince(s, 'me', 200), name)).toBe('Dad paid Internet, Mum ticked off Mop and 2 more.');
    expect(newsSummary(newsSince(s, 'me', 255), name)).toBe('Mum ticked off Mop and got Eggs.');
    expect(newsSummary(newsSince(home({ completions: [did('1', 'mum', 100), did('2', 'mum', 300)] }), 'me', 1), name)).toBe('Mum ticked off 2 chores.');
  });
  it('isn’t thrown off by a phone with its clock far ahead', () => {
    expect(latest(home({ completions: [did('1', 'mum', 9e15)] }), 1000)).toBe(3_601_000);
    expect(latest(home({}), 1000)).toBe(0);
  });
});

it('grows words more than headings', () => {
  expect([scaled(13, 1), scaled(15, 1.3), scaled(32, 1.3)]).toEqual([13, 19.5, 39.8]);
});
