import type { Expense, Settlement } from '../data/types';

export type SplitEntry = Pick<Expense, 'amountCents' | 'paidBy' | 'splitWith'>;
type PaidBack = Pick<Settlement, 'from' | 'to' | 'amountCents'>;
export type Debt = { from: string; to: string; cents: number };

/** An equal share each. Cents that don't divide go to the first few, always in the same order. */
export function shares(amountCents: number, people: string[]): Map<string, number> {
  const ids = [...new Set(people)].sort();
  const each = Math.floor(amountCents / ids.length);
  const extra = amountCents - each * ids.length;
  return new Map(ids.map((id, i) => [id, each + (i < extra ? 1 : 0)]));
}

/** What to save: null when nobody would owe the payer anything. */
export function cleanSplit(people: string[], paidBy: string): string[] | null {
  const ids = [...new Set(people)].sort();
  return ids.some((id) => id !== paidBy) ? ids : null;
}

/** Who's owed (above zero) and who owes (below). Anyone square is left out. */
export function balances(expenses: SplitEntry[], paidBack: PaidBack[]): Map<string, number> {
  const net = new Map<string, number>();
  const add = (id: string, cents: number) => net.set(id, (net.get(id) ?? 0) + cents);
  for (const e of expenses) {
    if (!e.splitWith?.length) continue;
    add(e.paidBy, e.amountCents);
    for (const [id, cents] of shares(e.amountCents, e.splitWith)) add(id, -cents);
  }
  for (const p of paidBack) {
    add(p.from, p.amountCents);
    add(p.to, -p.amountCents);
  }
  return new Map([...net].filter(([, cents]) => cents !== 0));
}

/** Whether `from` still owes at least this much and `to` is owed it, so the same payback isn't recorded twice. */
export function canPayBack(net: Map<string, number>, { from, to, amountCents }: PaidBack): boolean {
  return -(net.get(from) ?? 0) >= amountCents && (net.get(to) ?? 0) >= amountCents;
}

/** The fewest easy payments that make everyone square: whoever owes most pays whoever is owed most. */
export function debts(net: Map<string, number>): Debt[] {
  const order = (a: [string, number], b: [string, number]) => b[1] - a[1] || a[0].localeCompare(b[0]);
  const owed = [...net].filter(([, c]) => c > 0).sort(order);
  const owing = [...net].filter(([, c]) => c < 0).map(([id, c]): [string, number] => [id, -c]).sort(order);
  const out: Debt[] = [];
  for (let i = 0, j = 0; i < owing.length && j < owed.length; ) {
    const cents = Math.min(owing[i][1], owed[j][1]);
    out.push({ from: owing[i][0], to: owed[j][0], cents });
    if (!(owing[i][1] -= cents)) i++;
    if (!(owed[j][1] -= cents)) j++;
  }
  return out;
}
