import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { latest, newsSince } from '../../lib/news';
import { balances, debts } from '../../lib/split';
import { addDays, addMonths, today } from '../../lib/dates';
import { FriendlyError } from '../backend';
import { homeProgress, stockRows, todaysChores } from '../derive';
import { FirebaseBackend, normaliseInviteCode } from './backend';

// Runs the real backend against the Auth and Firestore emulators, with the
// security rules from firebase/firestore.rules. Use `npm run test:firebase`.

const apps: FirebaseApp[] = [];
const run = Date.now().toString(36);

function person(name: string) {
  const app = initializeApp({ apiKey: 'test-key', projectId: 'demo-nook', authDomain: 'demo-nook.firebaseapp.com' }, `${name}-${run}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const backend = new FirebaseBackend({ auth, db });
  const signIn = backend.signIn;
  if (signIn.kind !== 'password') throw new Error('expected password sign-in');
  return { backend, auth, db, signIn, email: `${name}-${run}@example.com` };
}

const alice = person('alice');
const bob = person('bob');
let homeId = '';

beforeAll(async () => {
  await alice.signIn.createAccount('Alice', alice.email, 'correct horse');
  await bob.signIn.createAccount('Bob', bob.email, 'battery staple');
});

afterAll(async () => {
  await Promise.all(apps.map((a) => deleteApp(a)));
});

describe('Firebase backend', () => {
  it('signs in with a password and explains wrong ones', async () => {
    const again = person('alice-again');
    await expect(again.signIn.signIn(alice.email, 'wrong password')).rejects.toThrow('That email and password don’t match.');
    await again.signIn.signIn(alice.email, 'correct horse');
    expect(await again.backend.currentUserId()).toBe(alice.auth.currentUser?.uid);
  });

  it('creating an account sets up the profile with your name', async () => {
    const profile = await alice.backend.getProfile();
    expect(profile).toMatchObject({ displayName: 'Alice', theme: 'minimal', funExtras: null });
    await expect(alice.signIn.createAccount('Alice', alice.email, 'another one')).rejects.toBeInstanceOf(FriendlyError);
  });

  it('creates a home with you as the owner and four places', async () => {
    homeId = await alice.backend.createHome('  Family home ');
    const homes = await alice.backend.listHomes();
    expect(homes).toEqual([{ id: homeId, name: 'Family home', myRole: 'owner', memberNames: ['You'] }]);
    const snap = await alice.backend.loadHome(homeId);
    expect(snap.locations.map((l) => l.name)).toEqual(['Fridge', 'Freezer', 'Pantry', 'Bathroom']);
    expect(snap.members).toEqual([expect.objectContaining({ displayName: 'Alice', role: 'owner' })]);
  });

  it('invites someone, who joins with the code typed loosely', async () => {
    const code = await alice.backend.createInvite(homeId);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    const typed = ` ${code.replace('-', '').toLowerCase()} `;
    expect(normaliseInviteCode(typed)).toBe(code);
    expect(await bob.backend.joinHome(typed)).toBe(homeId);
    // Joining twice is harmless.
    expect(await bob.backend.joinHome(code)).toBe(homeId);
    const homes = await bob.backend.listHomes();
    expect(homes[0]).toMatchObject({ name: 'Family home', myRole: 'member', memberNames: ['Alice', 'You'] });
  });

  it('refuses wrong invite codes', async () => {
    await expect(bob.backend.joinHome('ZZZZ-ZZZZ')).rejects.toThrow('That invite code is wrong or has expired.');
    await expect(bob.backend.joinHome('hello')).rejects.toThrow('That invite code is wrong or has expired.');
  });

  it('keeps private items private', async () => {
    const fridge = (await alice.backend.loadHome(homeId)).locations[0].id;
    const base = { locationId: fridge, expiryDate: '2026-12-20' as const, openedOn: null, daysGoodAfterOpening: null };
    await alice.backend.addItem(homeId, { ...base, name: 'Fresh milk', private: false });
    await alice.backend.addItem(homeId, { ...base, name: 'Eye drops', private: true });

    const aliceSees = (await alice.backend.loadHome(homeId)).items.map((i) => i.name).sort();
    const bobSees = (await bob.backend.loadHome(homeId)).items.map((i) => i.name);
    expect(aliceSees).toEqual(['Eye drops', 'Fresh milk']);
    expect(bobSees).toEqual(['Fresh milk']);
  });

  it('used-up items leave Stock and count as saved', async () => {
    const before = await bob.backend.loadHome(homeId);
    const milk = before.items.find((i) => i.name === 'Fresh milk')!;
    await bob.backend.finishItem(homeId, milk.id, 'used');
    const after = await alice.backend.loadHome(homeId);
    const finished = after.items.find((i) => i.id === milk.id)!;
    expect(finished).toMatchObject({ status: 'used', finishedBy: bob.auth.currentUser?.uid });
    expect(finished.finishedOn).not.toBeNull();
    expect(stockRows(after).some((r) => r.item.id === milk.id)).toBe(false);
    expect(homeProgress(after, alice.auth.currentUser!.uid).used).toBe(1);
  });

  it('completes chores for points, and only you can undo yours', async () => {
    const bobId = bob.auth.currentUser!.uid;
    await alice.backend.addChore(homeId, { title: 'Water the plants', assigneeId: bobId, points: 10, repeatEveryDays: 3 });
    let snap = await bob.backend.loadHome(homeId);
    const chore = snap.chores[0];
    const firstDue = chore.nextDue;
    await bob.backend.completeChore(homeId, chore.id);

    snap = await bob.backend.loadHome(homeId);
    const row = todaysChores(snap, bobId).find((c) => c.chore.id === chore.id)!;
    expect(row.done).toBe(true);
    expect(homeProgress(snap, bobId).myPoints).toBe(10);
    expect(snap.chores[0].nextDue).not.toBe(firstDue);

    await expect(alice.backend.uncompleteChore(homeId, row.myCompletionId!)).rejects.toThrow('You can only undo your own chores.');
    await bob.backend.uncompleteChore(homeId, row.myCompletionId!);
    snap = await bob.backend.loadHome(homeId);
    expect(snap.completions).toHaveLength(0);
    expect(snap.chores[0].nextDue).toBe(firstDue);
  });

  it('saves your theme, and your new name reaches your homes', async () => {
    await bob.backend.updateProfile({ theme: 'soda', funExtras: true, displayName: 'Bobby' });
    expect(await bob.backend.getProfile()).toMatchObject({ theme: 'soda', funExtras: true, displayName: 'Bobby', font: null });
    await bob.backend.updateProfile({ font: 'classic' });
    await bob.backend.updateProfile({ textSize: 'large' });
    expect(await bob.backend.getProfile()).toMatchObject({ theme: 'soda', font: 'classic', textSize: 'large' });
    const members = (await alice.backend.loadHome(homeId)).members.map((m) => m.displayName);
    expect(members).toEqual(['Alice', 'Bobby']);
  });

  it('saves reminder switches for one home', async () => {
    await bob.backend.updateMyReminders(homeId, { notifyChores: false });
    const me = (await bob.backend.loadHome(homeId)).members.find((m) => m.userId === bob.auth.currentUser!.uid)!;
    expect(me).toMatchObject({ notifyChores: false, notifyExpiry: true });
  });

  it('shares the shopping list, live', async () => {
    const changes: number[] = [];
    const stop = alice.backend.watchHome(homeId, () => changes.push(Date.now()));
    await bob.backend.addListItem(homeId, 'Eggs', '10');
    let list = (await alice.backend.loadHome(homeId)).listItems;
    expect(list).toEqual([expect.objectContaining({ name: 'Eggs', quantity: '10', checked: false, addedBy: bob.auth.currentUser!.uid })]);
    // Anyone in the home can edit a line; who added it stays the same.
    await alice.backend.updateListItem(homeId, list[0].id, ' Brown eggs ', '');
    list = (await bob.backend.loadHome(homeId)).listItems;
    expect(list[0]).toMatchObject({ name: 'Brown eggs', quantity: null, checked: false, addedBy: bob.auth.currentUser!.uid });
    await expect(alice.backend.updateListItem(homeId, 'nope', 'Eggs', null)).rejects.toThrow('gone from the list');
    await alice.backend.setListItemChecked(homeId, list[0].id, true);
    list = (await bob.backend.loadHome(homeId)).listItems;
    expect(list[0]).toMatchObject({ checked: true, checkedBy: alice.auth.currentUser!.uid });
    // Taken off, and put back just as it was, whoever does it.
    await bob.backend.removeListItems(homeId, [list[0].id]);
    expect((await alice.backend.loadHome(homeId)).listItems).toEqual([]);
    await alice.backend.restoreListItems(homeId, [list[0].id]);
    expect((await alice.backend.loadHome(homeId)).listItems).toEqual(list);
    await bob.backend.removeListItems(homeId, [list[0].id]);
    expect((await alice.backend.loadHome(homeId)).listItems).toEqual([]);
    // Bob's changes reached Alice's listener.
    await new Promise((r) => setTimeout(r, 300));
    stop();
    expect(changes.length).toBeGreaterThan(0);
  });

  it('puts shopping away all at once, and only once', async () => {
    const names = Array.from({ length: 60 }, (_, i) => `Thing ${i}`);
    const lines: string[] = [];
    for (const n of names.slice(0, 30)) lines.push(await alice.backend.addListItem(homeId, n, null));
    const items = names.map((name) => ({ name, quantity: null, locationId: null, expiryDate: null, openedOn: null, daysGoodAfterOpening: null, private: false }));
    const stocked = async () => (await alice.backend.loadHome(homeId)).items.filter((i) => i.name.startsWith('Thing')).length;
    const listed = async () => (await alice.backend.loadHome(homeId)).listItems.filter((l) => l.name.startsWith('Thing')).length;

    // One bad item: nothing is added, and everything is still on the list.
    await expect(alice.backend.putAway(homeId, [...items, { ...items[0], expiryDate: 'soon' }], lines)).rejects.toThrow();
    expect([await stocked(), await listed()]).toEqual([0, 30]);

    // Two people at the same moment: only one goes through.
    const both = await Promise.allSettled([alice.backend.putAway(homeId, items, lines), bob.backend.putAway(homeId, items, lines)]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect([await stocked(), await listed()]).toEqual([60, 0]);

    const ids = both.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    await alice.backend.undoPutAway(homeId, ids, lines);
    expect([await stocked(), await listed()]).toEqual([0, 30]);
    await alice.backend.removeListItems(homeId, lines);
  });

  it('two people can’t pay the same bill at once, and upkeep costs can be left out', async () => {
    const bobId = bob.auth.currentUser!.uid;
    await alice.backend.addBill(homeId, { title: 'Water', amountCents: 3000, payerId: null, repeatEveryMonths: 1, repeatEveryDays: null, nextDue: '2026-12-31' });
    const bill = (await alice.backend.loadHome(homeId)).bills.find((b) => b.title === 'Water')!;
    const payment = { amountCents: 3000, paidBy: bobId, paidOn: '2026-12-29' };
    const paidId = await bob.backend.payBill(homeId, bill.id, payment, bill.nextDue);
    await expect(alice.backend.payBill(homeId, bill.id, payment, bill.nextDue)).rejects.toThrow('Someone has just paid');
    await alice.backend.deleteExpense(homeId, paidId);
    await alice.backend.deleteBill(homeId, bill.id);

    await alice.backend.addUpkeep(homeId, { title: 'Fix the tap', kind: 'task', repeatEveryMonths: null, repeatEveryDays: null, nextDue: '2026-12-29', notes: null });
    const tap = (await alice.backend.loadHome(homeId)).upkeep.find((u) => u.title === 'Fix the tap')!;
    await bob.backend.completeUpkeep(homeId, tap.id, { doneOn: '2026-12-29', by: bobId, costCents: 8000, note: null, leaveOut: true });
    const done = (await alice.backend.loadHome(homeId)).upkeep.find((u) => u.id === tap.id)!;
    expect(done.history[0]).toMatchObject({ costCents: 8000, leaveOut: true });
    await alice.backend.updateUpkeepRecord(homeId, tap.id, done.history[0].id, { doneOn: '2026-12-29', by: bobId, costCents: 8000, note: null, leaveOut: false });
    expect((await bob.backend.loadHome(homeId)).upkeep.find((u) => u.id === tap.id)!.history[0].leaveOut).toBeUndefined();
    await alice.backend.deleteUpkeep(homeId, tap.id);
  });

  it('can put things back: items, upkeep, chores and list lines', async () => {
    const day = addMonths(today(), 1);
    await alice.backend.addItem(homeId, { name: 'Yoghurt', locationId: null, expiryDate: day, openedOn: null, daysGoodAfterOpening: null, private: false });
    const find = async () => (await bob.backend.loadHome(homeId)).items.find((i) => i.name === 'Yoghurt' && i.status === 'active');
    const item = (await find())!;
    await bob.backend.finishItem(homeId, item.id, 'binned');
    expect(await find()).toBeUndefined();
    await bob.backend.restoreItem(homeId, item);
    expect(await find()).toMatchObject({ id: item.id, expiryDate: day, finishedBy: null });
    await bob.backend.deleteItem(homeId, item.id);
    await bob.backend.restoreItem(homeId, item);
    expect(await find()).toMatchObject({ id: item.id, expiryDate: day });
    await bob.backend.deleteItem(homeId, item.id);

    await alice.backend.addUpkeep(homeId, { title: 'Clean filter', kind: 'task', repeatEveryMonths: 1, nextDue: day, notes: 'n' });
    const job = async () => (await bob.backend.loadHome(homeId)).upkeep.find((u) => u.title === 'Clean filter');
    const before = (await job())!;
    await bob.backend.completeUpkeep(homeId, before.id, { doneOn: today(), by: null, costCents: null, note: null });
    await bob.backend.restoreUpkeep(homeId, before);
    expect(await job()).toEqual(before);
    await bob.backend.deleteUpkeep(homeId, before.id);
    await bob.backend.restoreUpkeep(homeId, before);
    expect(await job()).toEqual(before);
    await bob.backend.deleteUpkeep(homeId, before.id);

    const line = await bob.backend.addListItem(homeId, 'Tofu', null);
    expect((await bob.backend.loadHome(homeId)).listItems.map((l) => l.id)).toContain(line);
    await bob.backend.deleteListItem(homeId, line);
  });

  it('tracks upkeep and warranties', async () => {
    await alice.backend.addUpkeep(homeId, { title: 'Service the aircon', kind: 'task', repeatEveryMonths: 3, nextDue: '2026-12-01', notes: null });
    await alice.backend.addUpkeep(homeId, { title: 'Fridge warranty', kind: 'warranty', repeatEveryMonths: 6, nextDue: '2027-06-30', notes: 'In the drawer' });
    let upkeep = (await bob.backend.loadHome(homeId)).upkeep;
    expect(upkeep.map((u) => [u.title, u.kind, u.repeatEveryMonths])).toEqual([
      ['Service the aircon', 'task', 3],
      ['Fridge warranty', 'warranty', null],
    ]);
    await bob.backend.completeUpkeep(homeId, upkeep[0].id, { ...{ doneOn: today(), by: null, costCents: null, note: null }, costCents: 12000, note: 'CoolAir' });
    upkeep = (await alice.backend.loadHome(homeId)).upkeep;
    expect(upkeep[0].lastDone).toBe(today());
    expect(upkeep[0].history).toMatchObject([{ doneOn: today(), costCents: 12000, note: 'CoolAir' }]);
    const [first] = upkeep[0].history;
    const loaded = async () => (await bob.backend.loadHome(homeId)).upkeep[0];
    await alice.backend.completeUpkeep(homeId, upkeep[0].id, { doneOn: '2025-01-05', by: null, costCents: null, note: null });
    await alice.backend.updateUpkeepRecord(homeId, upkeep[0].id, first.id, { doneOn: today(), by: null, costCents: 9000, note: null });
    expect(await loaded()).toMatchObject({ lastDone: today(), nextDue: addMonths(today(), 3), history: [{ costCents: 9000 }, { doneOn: '2025-01-05' }] });
    const before = await loaded();
    await bob.backend.deleteUpkeepRecord(homeId, before.id, before.history[1].id);
    expect((await loaded()).history).toHaveLength(1);
    await bob.backend.restoreUpkeep(homeId, before);
    expect(await loaded()).toEqual(before);
    await bob.backend.deleteUpkeepRecord(homeId, before.id, before.history[1].id);
    expect(upkeep[0].nextDue).toBe(addMonths(today(), 3));
    await alice.backend.deleteUpkeep(homeId, upkeep[1].id);
    expect((await alice.backend.loadHome(homeId)).upkeep).toHaveLength(1);
  });

  it('lets anyone in the home edit shared items, chores and upkeep', async () => {
    const bobId = bob.auth.currentUser!.uid;
    const item = { locationId: null, openedOn: null, daysGoodAfterOpening: null };
    await alice.backend.addItem(homeId, { ...item, name: 'Yogurt', expiryDate: '2027-01-01', private: false });
    await alice.backend.addItem(homeId, { ...item, name: 'Secret cake', expiryDate: null, private: true });
    await alice.backend.addChore(homeId, { title: 'Mop', assigneeId: null, points: 10, repeatEveryDays: 7 });
    let snap = await alice.backend.loadHome(homeId);
    const yogurt = snap.items.find((i) => i.name === 'Yogurt')!;
    const cake = snap.items.find((i) => i.name === 'Secret cake')!;
    const mop = snap.chores.find((c) => c.title === 'Mop')!;
    const job = snap.upkeep[0];

    await bob.backend.updateItem(homeId, yogurt.id, { name: 'Greek yogurt', locationId: snap.locations[1].id, expiryDate: '2027-01-09', openedOn: '2027-01-02', daysGoodAfterOpening: 3 });
    await bob.backend.updateChore(homeId, mop.id, { title: 'Mop the floor', assigneeId: bobId, points: 20, repeatEveryDays: 14, nextDue: '2027-01-10' });
    await bob.backend.updateUpkeep(homeId, job.id, { title: 'Deep clean the aircon', kind: 'task', repeatEveryMonths: 12, nextDue: '2027-06-01', notes: 'Ring first' });
    await expect(bob.backend.updateItem(homeId, cake.id, { ...item, name: 'Mine now', expiryDate: null })).rejects.toThrow();
    await alice.backend.updateItem(homeId, cake.id, { ...item, name: 'Birthday cake', expiryDate: null });

    snap = await alice.backend.loadHome(homeId);
    expect(snap.items.find((i) => i.id === yogurt.id)).toMatchObject({ name: 'Greek yogurt', locationId: snap.locations[1].id, expiryDate: '2027-01-09', openedOn: '2027-01-02', daysGoodAfterOpening: 3, visibility: 'shared' });
    expect(snap.items.find((i) => i.id === cake.id)).toMatchObject({ name: 'Birthday cake', visibility: 'private' });
    expect(snap.chores.find((c) => c.id === mop.id)).toMatchObject({ title: 'Mop the floor', assigneeId: bobId, points: 20, repeatEveryDays: 14, nextDue: '2027-01-10' });
    expect(snap.upkeep.find((u) => u.id === job.id)).toMatchObject({ title: 'Deep clean the aircon', repeatEveryMonths: 12, nextDue: '2027-06-01', notes: 'Ring first', lastDone: job.lastDone });

    // Someone used it up while it was being edited.
    await alice.backend.finishItem(homeId, yogurt.id, 'used');
    await expect(bob.backend.updateItem(homeId, yogurt.id, { ...item, name: 'Too late', expiryDate: null })).rejects.toThrow('That item is gone');
    await bob.backend.deleteChore(homeId, mop.id);
    await expect(alice.backend.updateChore(homeId, mop.id, { title: 'Mop', assigneeId: null, points: 5, repeatEveryDays: null, nextDue: null })).rejects.toThrow('That chore is gone');
  });

  it('tracks bills and expenses', async () => {
    const [aliceId, bobId] = [alice.auth.currentUser!.uid, bob.auth.currentUser!.uid];
    const t = today();
    const month = t.slice(0, 7);
    await alice.backend.addBill(homeId, { title: ' Internet ', amountCents: 4990, payerId: bobId, repeatEveryMonths: 1, nextDue: '2027-01-31' });
    let snap = await bob.backend.loadHome(homeId);
    const id = snap.bills[0].id;
    expect(snap.billsReady).toBe(true);
    expect(snap.bills[0]).toMatchObject({ title: 'Internet', amountCents: 4990, payerId: bobId, dueDay: 31 });

    await bob.backend.payBill(homeId, id, { amountCents: 5100, paidBy: aliceId, paidOn: t });
    await bob.backend.payBill(homeId, id, { amountCents: 4990, paidBy: bobId, paidOn: t });
    snap = await alice.backend.loadHome(homeId);
    expect(snap.bills[0].nextDue).toBe('2027-03-31');
    expect(snap.expenses.map((e) => [e.title, e.amountCents, e.paidBy]).sort()).toEqual([['Internet', 4990, bobId], ['Internet', 5100, aliceId]].sort());

    // Undoing the latest payment makes it due again; undoing the older one doesn't.
    const by = (uid: string) => snap.expenses.find((e) => e.paidBy === uid)!.id;
    await alice.backend.deleteExpense(homeId, by(aliceId));
    expect((await alice.backend.loadHome(homeId)).bills[0].nextDue).toBe('2027-03-31');
    await alice.backend.deleteExpense(homeId, by(bobId));
    expect((await alice.backend.loadHome(homeId)).bills[0].nextDue).toBe('2027-02-28');

    // A one-off is finished once it's paid.
    await alice.backend.updateBill(homeId, id, { title: 'Deposit', amountCents: null, payerId: null, repeatEveryMonths: null, nextDue: '2027-02-28' });
    await alice.backend.payBill(homeId, id, { amountCents: 100, paidBy: aliceId, paidOn: t });
    await expect(alice.backend.payBill(homeId, id, { amountCents: 100, paidBy: aliceId, paidOn: t })).rejects.toThrow('already paid');
    await alice.backend.deleteBill(homeId, id);

    await alice.backend.addExpense(homeId, { title: 'Groceries', amountCents: 8645, paidBy: aliceId, paidOn: `${month}-01` });
    snap = await bob.backend.loadHome(homeId);
    expect(snap.bills).toEqual([]);
    const groceries = snap.expenses.find((e) => e.title === 'Groceries')!;
    await bob.backend.updateExpense(homeId, groceries.id, { title: 'Weekly shop', amountCents: 9000, paidBy: bobId, paidOn: t });
    expect((await alice.backend.loadHome(homeId)).expenses.find((e) => e.id === groceries.id)).toMatchObject({ title: 'Weekly shop', amountCents: 9000, paidBy: bobId, paidOn: t });

    await bob.backend.updateMyReminders(homeId, { notifyBills: false });
    expect((await bob.backend.loadHome(homeId)).members.map((m) => [m.userId, m.notifyBills]).sort()).toEqual([[aliceId, true], [bobId, false]].sort());
  });

  it('says what the others did since you last looked', async () => {
    const a = alice.auth.currentUser!.uid;
    const b = bob.auth.currentUser!.uid;
    const since = latest(await alice.backend.loadHome(homeId), Date.now()) || 1;
    const chore = await bob.backend.addChore(homeId, { title: 'Mop', assigneeId: null, points: 5, repeatEveryDays: 7 });
    await bob.backend.completeChore(homeId, chore);
    const spent = await bob.backend.addExpense(homeId, { title: 'Rice', amountCents: 900, paidBy: b, paidOn: '2026-12-29' });
    const own = await alice.backend.addExpense(homeId, { title: 'Oil', amountCents: 500, paidBy: a, paidOn: '2026-12-29' });
    const snap = await alice.backend.loadHome(homeId);
    expect(newsSince(snap, a, since).map((n) => `${n.kind} ${n.what}`).sort()).toEqual(['chore Mop', 'spent Rice']);
    expect(newsSince(snap, a, latest(snap, Date.now()))).toEqual([]);
    expect(newsSince(snap, b, since).map((n) => n.what)).toEqual(['Oil']);
    for (const e of [spent, own]) await alice.backend.deleteExpense(homeId, e);
    await alice.backend.deleteChore(homeId, chore);
  });

  it('splits costs, and settles up once', async () => {
    const a = alice.auth.currentUser!.uid;
    const b = bob.auth.currentUser!.uid;
    const both = [a, b].sort();
    const owed = async () => { const s = await alice.backend.loadHome(homeId); return debts(balances(s.openSplits, s.settlements.filter((p) => !p.settledBy))); };
    await expect(bob.backend.setSplitCosts(homeId, true)).rejects.toThrow('Only owners');
    expect((await bob.backend.loadHome(homeId)).splitCosts).toBe(false);
    await alice.backend.setSplitCosts(homeId, true);
    expect((await bob.backend.loadHome(homeId)).splitCosts).toBe(true);

    // Years old and still counting; and one that isn't split.
    const old = await alice.backend.addExpense(homeId, { title: 'Sofa', amountCents: 100000, paidBy: a, paidOn: '2020-01-01', splitWith: both });
    const lunch = await bob.backend.addExpense(homeId, { title: 'Lunch', amountCents: 3000, paidBy: b, paidOn: '2026-12-29', splitWith: both });
    const alone = await bob.backend.addExpense(homeId, { title: 'Hat', amountCents: 2500, paidBy: b, paidOn: '2026-12-29', splitWith: null });
    expect(await owed()).toEqual([{ from: b, to: a, cents: 48500 }]);

    const part = await bob.backend.settleUp(homeId, { from: b, to: a, amountCents: 8500, paidOn: '2026-12-29' });
    expect(await owed()).toEqual([{ from: b, to: a, cents: 40000 }]);

    // Both record the same payback at once: only one counts, and it settles everything.
    const last = { from: b, to: a, amountCents: 40000, paidOn: '2026-12-29' };
    const tries = await Promise.allSettled([alice.backend.settleUp(homeId, last), bob.backend.settleUp(homeId, last)]);
    expect(tries.map((t) => t.status).sort()).toEqual(['fulfilled', 'rejected']);
    let snap = await alice.backend.loadHome(homeId);
    expect(snap.openSplits).toEqual([]);
    expect(snap.settlements.every((p) => p.settledBy)).toBe(true);
    expect(await owed()).toEqual([]);

    // What's settled keeps its amount, but its name can still be fixed.
    const change = { title: 'Lunch out', amountCents: 3000, paidBy: b, paidOn: '2026-12-29' };
    await expect(bob.backend.updateExpense(homeId, lunch, { ...change, amountCents: 9000 })).rejects.toThrow('settled up');
    await bob.backend.updateExpense(homeId, lunch, { ...change, splitWith: null });
    expect((await bob.backend.loadHome(homeId)).expenses.find((e) => e.id === lunch)).toMatchObject({ title: 'Lunch out', splitWith: both });

    // Taking the payback out brings it all back.
    const id = tries.flatMap((t) => (t.status === 'fulfilled' ? [t.value] : []))[0];
    await alice.backend.undoSettleUp(homeId, id);
    expect(await owed()).toEqual([{ from: b, to: a, cents: 40000 }]);
    await alice.backend.updateExpense(homeId, old, { title: 'Sofa', amountCents: 100000, paidBy: a, paidOn: '2020-01-01', splitWith: null });
    expect(await owed()).toEqual([{ from: a, to: b, cents: 10000 }]);
    await alice.backend.undoSettleUp(homeId, part);
    for (const e of [old, lunch, alone]) await alice.backend.deleteExpense(homeId, e);
    snap = await alice.backend.loadHome(homeId);
    expect([snap.openSplits, snap.settlements]).toEqual([[], []]);
    await alice.backend.setSplitCosts(homeId, false);
  });

  it('repeats upkeep and bills in days', async () => {
    const t = today();
    await alice.backend.addUpkeep(homeId, { title: 'Descale', kind: 'task', repeatEveryMonths: null, repeatEveryDays: 10, nextDue: t, notes: null });
    await alice.backend.addBill(homeId, { title: 'Cleaner', amountCents: 8000, payerId: null, repeatEveryMonths: null, repeatEveryDays: 14, nextDue: '2026-12-25' });
    const load = async () => {
      const s = await bob.backend.loadHome(homeId);
      return { job: s.upkeep.find((u) => u.title === 'Descale')!, bill: s.bills.find((b) => b.title === 'Cleaner')! };
    };
    const { job, bill } = await load();
    await bob.backend.completeUpkeep(homeId, job.id, { doneOn: today(), by: null, costCents: null, note: null });
    const paid = await bob.backend.payBill(homeId, bill.id, { amountCents: 8000, paidBy: bob.auth.currentUser!.uid, paidOn: t });
    expect(await load()).toMatchObject({ job: { repeatEveryDays: 10, nextDue: addDays(t, 10) }, bill: { repeatEveryDays: 14, nextDue: '2027-01-08' } });
    await bob.backend.deleteExpense(homeId, paid);
    await bob.backend.deleteUpkeep(homeId, job.id);
    await bob.backend.restoreUpkeep(homeId, job);
    expect(await load()).toMatchObject({ job: { repeatEveryDays: 10, nextDue: t }, bill: { nextDue: '2026-12-25' } });
    await bob.backend.deleteUpkeep(homeId, job.id);
    await bob.backend.deleteBill(homeId, bill.id);
  });

  it('still works while the published rules are older than bills', async () => {
    const rules = readFileSync(resolve(__dirname, '../../../firebase/firestore.rules'), 'utf8');
    const publish = async (content: string) => {
      const response = await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-nook:securityRules', {
        method: 'PUT',
        body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }),
      });
      expect(response.ok).toBe(true);
    };
    const from = rules.indexOf('// ---- bills and expenses');
    expect(from).toBeGreaterThan(0);
    try {
      await publish(`${rules.slice(0, from)}\n    }\n  }\n}\n`);
      const snap = await alice.backend.loadHome(homeId);
      expect(snap.billsReady).toBe(false);
      expect(snap.bills).toEqual([]);
      expect(snap.members).toHaveLength(2);
      await alice.backend.addChore(homeId, { title: 'Dust', assigneeId: null, points: 5, repeatEveryDays: 7 });
    } finally {
      await publish(rules);
    }
    expect((await alice.backend.loadHome(homeId)).billsReady).toBe(true);
  });

  it('only owners rename; the last owner can’t leave others behind', async () => {
    await expect(bob.backend.renameHome(homeId, 'Bob house')).rejects.toBeInstanceOf(FriendlyError);
    await alice.backend.renameHome(homeId, 'Our home');
    await expect(alice.backend.leaveHome(homeId)).rejects.toThrow('Make someone else an owner before you leave.');
  });

  it('leaving takes the home off your list and locks you out', async () => {
    await bob.backend.leaveHome(homeId);
    expect(await bob.backend.listHomes()).toEqual([]);
    await expect(getDoc(doc(bob.db, 'homes', homeId))).rejects.toThrow();
    expect((await alice.backend.listHomes())[0].memberNames).toEqual(['You']);
  });

  it('signs out', async () => {
    await bob.backend.signOut();
    expect(await bob.backend.currentUserId()).toBeNull();
  });
});
