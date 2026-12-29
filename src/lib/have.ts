import type { Item } from '../data/types';
import { formatDay, formatShortDay, today, type DateOnly } from './dates';
import { daysLeft, expiryDate } from './expiry';

/** Egg and eggs, tomato and tomatoes, are the same thing. */
export function sameKey(name: string): string {
  const s = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (/[^aeiou]ies$/.test(s)) return `${s.slice(0, -3)}y`;
  if (/oes$/.test(s)) return s.slice(0, -2);
  return /[^s]s$/.test(s) ? s.slice(0, -1) : s;
}

/** "You already have 2, next use by Fri 1 Jan", or null. Anything past its date doesn't count: you'd want a new one. */
export function haveAlready(name: string, items: Item[], on: DateOnly = today()): string | null {
  const key = sameKey(name);
  if (!key) return null;
  const mine = items.filter((i) => i.status === 'active' && sameKey(i.name) === key && (daysLeft(i, on) ?? 0) >= 0);
  if (!mine.length) return null;
  const only = mine.length === 1 ? mine[0].quantity?.trim() : null;
  // "5 kg" can't be added up, so it's shown as it is when it's the only one.
  const amount = only || String(mine.reduce((n, i) => n + (/^\d{1,3}$/.test(i.quantity?.trim() ?? '') ? Number(i.quantity) : 1), 0));
  const soonest = mine.map((i) => expiryDate(i)).filter((d): d is DateOnly => !!d).sort()[0];
  const by = soonest && (soonest.slice(0, 4) === on.slice(0, 4) ? formatShortDay(soonest) : formatDay(soonest));
  return `You already have ${amount}${by ? `, ${amount === '1' ? '' : 'next '}use by ${by}` : ''}`;
}
