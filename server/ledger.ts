import { Timestamp, type DocumentReference, type DocumentSnapshot, type Firestore } from 'firebase-admin/firestore';
import { addDays, type DateOnly } from '../src/lib/dates';

/**
 * Connects nook to Lazy Ledger, a personal expense tracker. Each person links
 * their own account with a code; after that, what they paid for a home is sent
 * to their ledger, and later edits and deletes follow. Nothing comes back.
 *
 *   users/{uid}/connections/lazy-ledger   the code; the security rules let nobody read it
 *   homes/{homeId}/ledgerSync/{expenseId} whose ledger an expense is in, and what was sent
 *
 * Every sync compares the home's recent expenses with what was sent, so one
 * that was missed (no signal, ledger down) is caught up by the next.
 */
export const LEDGER_URL = 'https://lxsbqzuotutpyoeiskyu.supabase.co/functions/v1/nook';
/** How far back a sync looks. */
const DAYS_BACK = 62;

/** Sends one request to a ledger and returns the HTTP status. Throws if it can't be reached. */
export type LedgerCall = (code: string, body: Record<string, unknown>) => Promise<number>;

export const callLedger: LedgerCall = async (code, body) => {
  const response = await fetch(LEDGER_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${code}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  return response.status;
};

const connectionRef = (db: Firestore, uid: string) => db.doc(`users/${uid}/connections/lazy-ledger`);

export type LedgerStatus = 'connected' | 'broken' | 'off';

export async function ledgerStatus(db: Firestore, uid: string): Promise<LedgerStatus> {
  const doc = await connectionRef(db, uid).get();
  if (!doc.exists) return 'off';
  return doc.get('broken') ? 'broken' : 'connected';
}

/** Returns what went wrong, in words to show, or null if it's connected. */
export async function connectLedger(db: Firestore, uid: string, code: unknown, call: LedgerCall = callLedger): Promise<string | null> {
  const clean = typeof code === 'string' ? code.trim() : '';
  if (!/^ll_app_[0-9a-f]{48}$/.test(clean)) {
    return 'That doesn’t look like a connect code. In Lazy Ledger, open Settings → Connected apps and copy the nook code.';
  }
  let status: number;
  try {
    status = await call(clean, { action: 'check' });
  } catch {
    return 'Couldn’t reach Lazy Ledger. Try again in a minute.';
  }
  if (status === 401) return 'Lazy Ledger doesn’t know that code. Make a new one there and try again.';
  if (status !== 200) return 'Lazy Ledger had a problem. Try again in a minute.';
  const ref = connectionRef(db, uid);
  const before = await ref.get();
  // Reconnecting keeps the first date, so anything paid while it was broken still goes over.
  await ref.set({ code: clean, connectedAt: before.get('connectedAt') ?? Timestamp.now(), broken: false });
  return null;
}

export async function disconnectLedger(db: Firestore, uid: string): Promise<void> {
  await connectionRef(db, uid).delete();
}

type Link = { ref: DocumentReference; code: string; connectedAt: Timestamp };

/** Brings the ledgers of everyone in a home up to date with what they paid. */
export async function syncHome(db: Firestore, homeId: string, on: DateOnly, call: LedgerCall = callLedger): Promise<{ sent: number; failed: number }> {
  const home = db.doc(`homes/${homeId}`);
  const memberIds: string[] = (await home.get()).get('memberIds') ?? [];
  const links = new Map<string, Link | null>();
  const linkOf = async (uid: string): Promise<Link | null> => {
    if (!links.has(uid)) {
      const doc = await connectionRef(db, uid).get();
      const usable = doc.exists && !doc.get('broken');
      links.set(uid, usable ? { ref: doc.ref, code: doc.get('code'), connectedAt: doc.get('connectedAt') } : null);
    }
    return links.get(uid) ?? null;
  };
  const result = { sent: 0, failed: 0 };
  if (!(await Promise.all(memberIds.map(linkOf))).some(Boolean)) return result;

  const since = addDays(on, -DAYS_BACK);
  const [recent, sentBefore] = await Promise.all([
    home.collection('expenses').where('paidOn', '>=', since).get(),
    home.collection('ledgerSync').where('paidOn', '>=', since).get(),
  ]);
  const expenses = new Map<string, DocumentSnapshot>(recent.docs.map((d) => [d.id, d]));
  const synced = new Map<string, DocumentSnapshot>(sentBefore.docs.map((d) => [d.id, d]));
  // Its date may have moved in or out of the window, so look up the other half of each pair.
  const missingExpenses = [...synced.keys()].filter((id) => !expenses.has(id)).map((id) => home.collection('expenses').doc(id));
  const missingSynced = [...expenses.keys()].filter((id) => !synced.has(id)).map((id) => home.collection('ledgerSync').doc(id));
  if (missingExpenses.length) for (const d of await db.getAll(...missingExpenses)) expenses.set(d.id, d);
  if (missingSynced.length) for (const d of await db.getAll(...missingSynced)) synced.set(d.id, d);

  /** False if it didn't get through; the next sync tries again. */
  const send = async (uid: string, link: Link, body: Record<string, unknown>): Promise<boolean> => {
    let status = 0;
    try {
      status = await call(link.code, body);
    } catch {
      // Couldn't be reached.
    }
    if (status === 200) {
      result.sent++;
      return true;
    }
    result.failed++;
    if (status === 401) {
      // They made a new code or disconnected in Lazy Ledger. Stop, and let nook say so.
      links.set(uid, null);
      await link.ref.update({ broken: true });
    }
    return false;
  };

  for (const [id, expense] of expenses) {
    const was = synced.get(id);
    const wasWith: string | null = was?.exists ? was.get('uid') : null;
    const syncRef = home.collection('ledgerSync').doc(id);
    const paidBy: string | null = expense.exists ? expense.get('paidBy') : null;
    const remoteId = `${homeId}_${id}`;

    // Deleted, or someone else paid after all: take it out of the ledger it was in.
    if (wasWith && wasWith !== paidBy) {
      const link = await linkOf(wasWith);
      if (link && !(await send(wasWith, link, { action: 'delete', id: remoteId }))) continue;
      // Without a link it can't be removed there; they've disconnected and keep what they had.
      await syncRef.delete();
    }
    if (!paidBy || !memberIds.includes(paidBy)) continue;
    const link = await linkOf(paidBy);
    if (!link) continue;
    const isUpdate = wasWith === paidBy;
    // Only what's added after connecting, so years of history don't flood the Inbox.
    if (!isUpdate && !(expense.get('createdAt').toMillis() >= link.connectedAt.toMillis())) continue;
    const payment = {
      title: expense.get('title'),
      amount_cents: expense.get('amountCents'),
      paid_on: expense.get('paidOn'),
      bill: expense.get('billId') !== null,
    };
    const content = JSON.stringify(payment);
    if (isUpdate && was!.get('content') === content) continue;
    if (await send(paidBy, link, { action: isUpdate ? 'update' : 'create', id: remoteId, ...payment })) {
      await syncRef.set({ uid: paidBy, content, paidOn: payment.paid_on });
    }
  }
  return result;
}

/** The morning catch-up: every home of everyone who has connected a ledger. */
export async function syncEveryone(db: Firestore, on: DateOnly, call: LedgerCall = callLedger): Promise<{ sent: number; failed: number }> {
  const connections = await db.collectionGroup('connections').get();
  const homes = new Set<string>();
  for (const c of connections.docs) {
    if (c.get('broken')) continue;
    const theirs = await db.collection('homes').where('memberIds', 'array-contains', c.ref.parent.parent!.id).select().get();
    theirs.docs.forEach((h) => homes.add(h.id));
  }
  const total = { sent: 0, failed: 0 };
  for (const id of homes) {
    const one = await syncHome(db, id, on, call);
    total.sent += one.sent;
    total.failed += one.failed;
  }
  return total;
}
