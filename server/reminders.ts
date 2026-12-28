import type { Firestore } from 'firebase-admin/firestore';
import { daysBetween, type DateOnly } from '../src/lib/dates';
import { daysLeft } from '../src/lib/expiry';
import { formatMoney } from '../src/lib/money';
import { daysAhead } from '../src/lib/repeat';
import type { Item, Upkeep } from '../src/data/types';

/**
 * The morning digest: for each person's device, what to use up, which of
 * their chores are due, and upkeep coming up, across all their homes. Built
 * with the Admin SDK, which reads past the security rules, so it applies the
 * same visibility itself: shared items, plus only your own private ones.
 */

export type Digest = { uid: string; deviceId: string; token: string; title: string; body: string };

/** What the digest needs to send one message; firebase-admin's Messaging fits this. */
export type Sender = {
  send(message: { token: string; webpush: { headers: Record<string, string>; data: Record<string, string> } }): Promise<string>;
};

/** How far ahead each kind of reminder looks. */
export const EXPIRY_DAYS_AHEAD = 3;
export const TASK_DAYS_AHEAD = 3;
export const BILL_DAYS_AHEAD = 3;
/** An unpaid bill keeps coming up for this long after it was due. */
export const BILL_DAYS_OVERDUE = 7;
/** Warranties get a reminder on these days before they end. */
export const WARRANTY_NOTICE_DAYS = [30, 7, 1];

/** The calendar date at `now` in a time zone, as YYYY-MM-DD. */
export function dateIn(timeZone: string, now: Date): DateOnly {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now) as DateOnly;
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now) as DateOnly;
  }
}

type HomeData = {
  id: string;
  name: string;
  members: Map<string, { notifyExpiry: boolean; notifyChores: boolean; notifyUpkeep: boolean; notifyBills: boolean }>;
  items: Item[];
  chores: { title: string; assigneeId: string | null; nextDue: DateOnly | null }[];
  upkeep: Upkeep[];
  bills: { title: string; amountCents: number | null; payerId: string | null; nextDue: DateOnly | null; repeatEveryDays: number | null }[];
};

async function loadHomes(db: Firestore, onlyFor?: string): Promise<HomeData[]> {
  const all = db.collection('homes');
  const homes = await (onlyFor ? all.where('memberIds', 'array-contains', onlyFor) : all).get();
  return Promise.all(
    homes.docs
      .filter((h) => (h.get('memberIds') ?? []).length > 0)
      .map(async (h) => {
        const [members, items, chores, upkeep, bills] = await Promise.all([
          h.ref.collection('members').get(),
          h.ref.collection('items').where('status', '==', 'active').get(),
          h.ref.collection('chores').get(),
          h.ref.collection('upkeep').get(),
          h.ref.collection('bills').get(),
        ]);
        const memberIds: string[] = h.get('memberIds');
        return {
          id: h.id,
          name: h.get('name'),
          members: new Map(
            members.docs
              .filter((m) => memberIds.includes(m.id))
              .map((m) => [m.id, { notifyExpiry: m.get('notifyExpiry') !== false, notifyChores: m.get('notifyChores') !== false, notifyUpkeep: m.get('notifyUpkeep') !== false, notifyBills: m.get('notifyBills') !== false }]),
          ),
          items: items.docs.map((d) => ({ id: d.id, homeId: h.id, ...d.data() }) as Item),
          chores: chores.docs.map((d) => ({ title: d.get('title'), assigneeId: d.get('assigneeId') ?? null, nextDue: d.get('nextDue') ?? null })),
          upkeep: upkeep.docs.map((d) => ({ id: d.id, homeId: h.id, ...d.data() }) as Upkeep),
          bills: bills.docs.map((d) => ({
            title: d.get('title'),
            amountCents: d.get('amountCents') ?? null,
            // A payer who has left no longer gets reminders, so tell everyone.
            payerId: memberIds.includes(d.get('payerId')) ? d.get('payerId') : null,
            nextDue: d.get('nextDue') ?? null,
            repeatEveryDays: d.get('repeatEveryDays') ?? null,
          })),
        };
      }),
  );
}

/** "today", "tomorrow", "in 3 days", "went off yesterday": reads well inside a sentence. */
function whenLabel(days: number): string {
  if (days < 0) return 'went off yesterday';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

const list = (names: string[]) => (names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`);

/** Two milks going off the same day are "2 × Milk (tomorrow)", not two entries. */
function together(things: { name: string; when: string }[]): string[] {
  const counts = new Map<string, number>();
  for (const { name, when } of things) counts.set(`${name} (${when})`, (counts.get(`${name} (${when})`) ?? 0) + 1);
  return [...counts].map(([text, n]) => (n > 1 ? `${n} × ${text}` : text));
}

/** The lines one person should see for one home today; empty when there's nothing. */
export function linesFor(home: HomeData, uid: string, on: DateOnly): string[] {
  const prefs = home.members.get(uid);
  if (!prefs) return [];
  const lines: string[] = [];

  if (prefs.notifyExpiry) {
    const soon = home.items
      .filter((i) => i.visibility === 'shared' || i.ownerId === uid)
      .map((i) => ({ item: i, days: daysLeft(i, on) }))
      .filter((r): r is { item: Item; days: number } => r.days !== null && r.days >= -1 && r.days <= EXPIRY_DAYS_AHEAD)
      .sort((a, b) => a.days - b.days);
    if (soon.length) lines.push(`Use soon: ${list(together(soon.map((r) => ({ name: r.item.name, when: whenLabel(r.days) }))))}`);
  }

  if (prefs.notifyChores) {
    const due = home.chores.filter((c) => c.assigneeId === uid && c.nextDue !== null && c.nextDue <= on);
    if (due.length) lines.push(`Your chores: ${list(due.map((c) => c.title))}`);
  }

  if (prefs.notifyUpkeep) {
    const upkeep = home.upkeep
      .filter((u) => u.nextDue !== null)
      .map((u) => ({ u, days: daysBetween(on, u.nextDue!) }))
      .filter(({ u, days }) => (u.kind === 'warranty' ? WARRANTY_NOTICE_DAYS.includes(days) : days >= 0 && days <= daysAhead(TASK_DAYS_AHEAD, u)))
      .map(({ u, days }) =>
        u.kind === 'warranty'
          ? `${u.title} warranty ends ${days === 1 ? 'tomorrow' : `in ${days} days`}`
          : `${u.title} ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`,
      );
    if (upkeep.length) lines.push(`Upkeep: ${list(upkeep)}`);
  }

  if (prefs.notifyBills) {
    const bills = home.bills
      .filter((b) => b.nextDue !== null && (b.payerId === null || b.payerId === uid))
      .map((b) => ({ b, days: daysBetween(on, b.nextDue!) }))
      .filter(({ b, days }) => days <= daysAhead(BILL_DAYS_AHEAD, b) && days >= -BILL_DAYS_OVERDUE)
      .sort((x, y) => x.days - y.days)
      .map(({ b, days }) => `${b.title}${b.amountCents === null ? '' : ` ${formatMoney(b.amountCents)}`} (${days < 0 ? 'overdue' : whenLabel(days)})`);
    if (bills.length) lines.push(`Bills: ${list(bills)}`);
  }
  return lines;
}

/** This morning's digests, one per device with something to say: everyone's, or just one person's. */
export async function buildDigests(db: Firestore, now: Date, onlyFor?: string): Promise<Digest[]> {
  const homes = await loadHomes(db, onlyFor);
  const people = onlyFor ? [onlyFor] : new Set(homes.flatMap((h) => [...h.members.keys()]));
  const digests: Digest[] = [];

  for (const uid of people) {
    const devices = await db.collection('users').doc(uid).collection('devices').get();
    for (const device of devices.docs) {
      const on = dateIn(device.get('timeZone') || 'UTC', now);
      const sections = homes
        .filter((h) => h.members.has(uid))
        .map((h) => ({ home: h, lines: linesFor(h, uid, on) }))
        .filter((s) => s.lines.length > 0);
      if (sections.length === 0) continue;
      const one = sections.length === 1;
      digests.push({
        uid,
        deviceId: device.id,
        token: device.get('token'),
        title: one ? `nook · ${sections[0].home.name}` : 'nook · this morning',
        body: sections.map((s) => (one ? s.lines.join('\n') : `${s.home.name}: ${s.lines.join('; ')}`)).join('\n'),
      });
    }
  }
  return digests;
}

const GONE = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

/** Sends each digest. Devices whose token no longer works are removed. */
export async function sendDigests(db: Firestore, sender: Sender, digests: Digest[], url = '/') {
  let sent = 0;
  let removed = 0;
  const failed: string[] = [];
  for (const d of digests) {
    try {
      await sender.send({
        token: d.token,
        // Data-only, so nook's service worker decides how it looks. High urgency,
        // or a phone that is saving battery can hold it back for hours.
        webpush: { headers: { Urgency: 'high', TTL: String(12 * 3600) }, data: { title: d.title, body: d.body, url, tag: 'nook-morning' } },
      });
      sent++;
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (GONE.has(code)) {
        await db.collection('users').doc(d.uid).collection('devices').doc(d.deviceId).delete();
        removed++;
      } else {
        failed.push(code || String(e));
      }
    }
  }
  return { sent, removed, failed };
}

/**
 * Sends one person their real reminder now, so they can check it works. Devices
 * with nothing due get a message saying so.
 */
export async function sendTest(db: Firestore, sender: Sender, uid: string) {
  const [devices, due] = await Promise.all([
    db.collection('users').doc(uid).collection('devices').get(),
    buildDigests(db, new Date(), uid),
  ]);
  const digests = devices.docs.map(
    (d): Digest =>
      due.find((x) => x.deviceId === d.id) ?? {
        uid,
        deviceId: d.id,
        token: d.get('token'),
        title: 'nook',
        body: 'Notifications are working. Nothing needs a reminder today.',
      },
  );
  return sendDigests(db, sender, digests);
}
