import type { HomeSnapshot } from '../data/types';
import { formatMoney } from './money';

type Kind = 'paid' | 'spent' | 'payback' | 'chore' | 'upkeep' | 'got' | 'list' | 'stock' | 'used' | 'binned';

/** Something someone else in the home did. `at` is in milliseconds. */
export type News = { key: string; at: number; by: string; kind: Kind; what: string; detail?: string };

const SAYS: Record<Kind, { one(what: string): string; many(n: number): string }> = {
  paid: { one: (w) => `paid ${w}`, many: (n) => `paid ${n} bills` },
  spent: { one: (w) => `paid for ${w}`, many: (n) => `paid for ${n} things` },
  payback: { one: () => 'recorded a payback', many: (n) => `recorded ${n} paybacks` },
  chore: { one: (w) => `ticked off ${w}`, many: (n) => `ticked off ${n} chores` },
  upkeep: { one: (w) => `ticked off ${w}`, many: (n) => `ticked off ${n} upkeep jobs` },
  got: { one: (w) => `got ${w}`, many: (n) => `got ${n} things on the list` },
  list: { one: (w) => `put ${w} on the list`, many: (n) => `put ${n} things on the list` },
  stock: { one: (w) => `added ${w} to Stock`, many: (n) => `added ${n} things to Stock` },
  used: { one: (w) => `used up ${w}`, many: (n) => `used up ${n} things` },
  binned: { one: (w) => `binned ${w}`, many: (n) => `binned ${n} things` },
};
/** What's said first when there isn't room for everything. */
const ORDER = Object.keys(SAYS) as Kind[];

/** Everything that says when it happened, whoever did it, newest first. */
function everything(s: HomeSnapshot): News[] {
  const chores = new Map(s.chores.map((c) => [c.id, c.title]));
  const list: News[] = [];
  const add = (key: string, at: number | undefined, by: string | null | undefined, kind: Kind, what: string, detail?: string) => {
    if (at && by) list.push({ key: `${kind} ${key}`, at, by, kind, what, detail });
  };
  for (const e of s.expenses) add(e.id, e.at, e.addedBy, e.billId ? 'paid' : 'spent', e.title, formatMoney(e.amountCents));
  for (const p of s.settlements) add(p.id, p.at, p.addedBy, 'payback', '', formatMoney(p.amountCents));
  for (const d of s.completions) add(d.id, d.at, d.userId, 'chore', chores.get(d.choreId) ?? 'a chore');
  for (const u of s.upkeep) for (const r of u.history) add(`${u.id} ${r.id}`, r.at, r.by, 'upkeep', u.title);
  for (const l of s.listItems) {
    add(l.id, l.at, l.addedBy, 'list', l.name);
    if (l.checked) add(l.id, l.checkedAt, l.checkedBy, 'got', l.name);
  }
  for (const i of s.items) {
    if (i.status === 'active') add(i.id, i.at, i.addedBy, 'stock', i.name);
    if (i.status === 'used' || i.status === 'binned') add(i.id, i.finishedAt, i.finishedBy, i.status, i.name);
  }
  return list.sort((a, b) => b.at - a.at);
}

/** What other people have done since then, newest first. */
export function newsSince(s: HomeSnapshot, me: string, since: number): News[] {
  return everything(s).filter((n) => n.at > since && n.by !== me);
}

/** The time of the latest thing in the home. By the server's clock, so a phone set wrong misses nothing. */
export function latest(s: HomeSnapshot, now: number): number {
  return Math.min(everything(s)[0]?.at ?? 0, now + 3_600_000);
}

export function newsLine(n: News): string {
  return SAYS[n.kind].one(n.what);
}

/** "Dad paid Internet, Mum ticked off 3 chores and 2 more". */
export function newsSummary(news: News[], name: (id: string) => string): string {
  const groups = new Map<string, News[]>();
  for (const n of news) groups.set(`${n.kind} ${n.by}`, [...(groups.get(`${n.kind} ${n.by}`) ?? []), n]);
  const sorted = [...groups.values()].sort((a, b) => ORDER.indexOf(a[0].kind) - ORDER.indexOf(b[0].kind));
  const said = sorted.slice(0, 2);
  const more = news.length - said.reduce((n, g) => n + g.length, 0);
  // One person's name is only said once.
  const parts = said.map((g, i) => `${i && g[0].by === said[0][0].by ? '' : `${name(g[0].by)} `}${g.length === 1 ? newsLine(g[0]) : SAYS[g[0].kind].many(g.length)}`);
  return `${parts.join(more ? ', ' : ' and ')}${more ? ` and ${more} more` : ''}.`;
}
