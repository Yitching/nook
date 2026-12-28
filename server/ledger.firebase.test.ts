import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { FirebaseBackend } from '../src/data/firebase/backend';
import { addDays, today } from '../src/lib/dates';
import { connectLedger, disconnectLedger, ledgerStatus, syncEveryone, syncHome, type LedgerCall } from './ledger';

// The Lazy Ledger link, run against the emulators with a pretend ledger.
const run = Date.now().toString(36);
const apps: FirebaseApp[] = [];
const adminApp = initializeAdminApp({ projectId: 'demo-nook' }, `ledger-${run}`);
const db = getAdminFirestore(adminApp);

function person(name: string) {
  const app = initializeApp({ apiKey: 'test-key', projectId: 'demo-nook', authDomain: 'demo-nook.firebaseapp.com' }, `${name}-${run}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const store = getFirestore(app);
  connectFirestoreEmulator(store, '127.0.0.1', 8080);
  return { backend: new FirebaseBackend({ auth, db: store }), uid: () => auth.currentUser!.uid, email: `${name}-${run}@example.com` };
}
const alice = person('ledger-alice');
const bob = person('ledger-bob');
const CODES = { alice: `ll_app_${'a'.repeat(48)}`, bob: `ll_app_${'b'.repeat(48)}` };

/** Each code's ledger, and every request made. */
let ledgers: Map<string, Map<string, Record<string, unknown>>>;
let log: string[];
let down = false;
const revoked = new Set<string>();
const call: LedgerCall = async (code, body) => {
  if (down) throw new Error('unreachable');
  const ledger = ledgers.get(code);
  if (!ledger || revoked.has(code)) return 401;
  const { action, id, ...rest } = body;
  if (action !== 'check') log.push(`${code[7]} ${action} ${rest.title ?? ''}`.trim());
  if (action === 'create' || (action === 'update' && ledger.has(id as string))) ledger.set(id as string, rest);
  if (action === 'delete') ledger.delete(id as string);
  return 200;
};
const inLedger = (code: string) => [...ledgers.get(code)!.values()].map((e) => [e.title, e.amount_cents, e.bill]);

let homeId: string;
const t = today();
const sync = () => syncHome(db, homeId, t, call);

beforeAll(async () => {
  for (const p of [alice, bob]) {
    if (p.backend.signIn.kind !== 'password') throw new Error('expected password sign-in');
    await p.backend.signIn.createAccount(p.email.split('-')[1], p.email, 'password123');
  }
  homeId = await alice.backend.createHome('Ledger home');
  await bob.backend.joinHome(await alice.backend.createInvite(homeId));
  ledgers = new Map(Object.values(CODES).map((c) => [c, new Map()]));
});
beforeEach(() => {
  log = [];
});
afterAll(async () => {
  await Promise.all(apps.map((a) => deleteApp(a)));
  await deleteAdminApp(adminApp);
});

it('connects only with a code the ledger knows', async () => {
  expect(await connectLedger(db, alice.uid(), 'hello', call)).toMatch(/doesn’t look like/);
  expect(await connectLedger(db, alice.uid(), `ll_app_${'c'.repeat(48)}`, call)).toMatch(/doesn’t know/);
  down = true;
  expect(await connectLedger(db, alice.uid(), CODES.alice, call)).toMatch(/Couldn’t reach/);
  down = false;
  expect(await ledgerStatus(db, alice.uid())).toBe('off');
});

it('sends what you paid after connecting, and nobody else’s', async () => {
  await alice.backend.addExpense(homeId, { title: 'Before', amountCents: 100, paidBy: alice.uid(), paidOn: t });
  expect(await connectLedger(db, alice.uid(), ` ${CODES.alice}\n`, call)).toBeNull();
  expect(await ledgerStatus(db, alice.uid())).toBe('connected');
  await alice.backend.addBill(homeId, { title: 'Internet', amountCents: 4990, payerId: null, repeatEveryMonths: 1, nextDue: t });
  const bill = (await alice.backend.loadHome(homeId)).bills[0];
  await alice.backend.payBill(homeId, bill.id, { amountCents: 4990, paidBy: alice.uid(), paidOn: t });
  // Bob can record what Alice paid.
  await bob.backend.addExpense(homeId, { title: 'Groceries', amountCents: 8645, paidBy: alice.uid(), paidOn: addDays(t, -1) });
  await alice.backend.addExpense(homeId, { title: 'Kettle', amountCents: 5990, paidBy: bob.uid(), paidOn: t });
  await sync();
  expect(inLedger(CODES.alice).sort()).toEqual([['Groceries', 8645, false], ['Internet', 4990, true]]);
  expect(inLedger(CODES.bob)).toEqual([]);
  log = [];
  await sync();
  expect(log).toEqual([]);
});

it('follows edits, a change of payer, and deletes', async () => {
  expect(await connectLedger(db, bob.uid(), CODES.bob, call)).toBeNull();
  const find = async (title: string) => (await alice.backend.loadHome(homeId)).expenses.find((e) => e.title === title)!;
  const groceries = await find('Groceries');
  await alice.backend.updateExpense(homeId, groceries.id, { ...groceries, title: 'Weekly shop', amountCents: 9000 });
  await sync();
  expect(log).toEqual(['a update Weekly shop']);
  // It was Bob who paid. Bob connected after it was added, so it only leaves Alice's.
  await alice.backend.updateExpense(homeId, groceries.id, { ...groceries, title: 'Weekly shop', paidBy: bob.uid() });
  await alice.backend.deleteExpense(homeId, (await find('Internet')).id);
  await sync();
  expect(inLedger(CODES.alice)).toEqual([]);
  expect(inLedger(CODES.bob)).toEqual([]);
  // A new one moves between ledgers.
  await alice.backend.addExpense(homeId, { title: 'Lamp', amountCents: 3000, paidBy: alice.uid(), paidOn: t });
  await sync();
  const lamp = await find('Lamp');
  await bob.backend.updateExpense(homeId, lamp.id, { ...lamp, paidBy: bob.uid() });
  await sync();
  expect(inLedger(CODES.alice)).toEqual([]);
  expect(inLedger(CODES.bob)).toEqual([['Lamp', 3000, false]]);
  // Moving the date out of the synced window is an edit, not a delete.
  await bob.backend.updateExpense(homeId, lamp.id, { ...lamp, paidBy: bob.uid(), paidOn: addDays(t, -90) });
  await sync();
  expect(inLedger(CODES.bob)).toEqual([['Lamp', 3000, false]]);
});

it('catches up after the ledger was unreachable', async () => {
  down = true;
  await alice.backend.addExpense(homeId, { title: 'Bulbs', amountCents: 1890, paidBy: alice.uid(), paidOn: t });
  expect(await sync()).toEqual({ sent: 0, failed: 1 });
  down = false;
  await syncEveryone(db, t, call);
  expect(inLedger(CODES.alice)).toEqual([['Bulbs', 1890, false]]);
});

it('says when a code stops working, and catches up once reconnected', async () => {
  revoked.add(CODES.alice);
  await alice.backend.addExpense(homeId, { title: 'Soap', amountCents: 500, paidBy: alice.uid(), paidOn: t });
  await sync();
  expect(await ledgerStatus(db, alice.uid())).toBe('broken');
  revoked.delete(CODES.alice);
  expect(await connectLedger(db, alice.uid(), CODES.alice, call)).toBeNull();
  await sync();
  expect(inLedger(CODES.alice).map((e) => e[0])).toEqual(['Bulbs', 'Soap']);
});

it('stops when you disconnect', async () => {
  await disconnectLedger(db, alice.uid());
  expect(await ledgerStatus(db, alice.uid())).toBe('off');
  await alice.backend.addExpense(homeId, { title: 'Mop', amountCents: 700, paidBy: alice.uid(), paidOn: t });
  await sync();
  expect(inLedger(CODES.alice).map((e) => e[0])).toEqual(['Bulbs', 'Soap']);
});
