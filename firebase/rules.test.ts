import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  deleteDoc, deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

// Alice owns "Family home". Bob lives there too. Eve is not a member.
let env: RulesTestEnvironment;

const db = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const alice = () => db('alice');
const bob = () => db('bob');
const eve = () => db('eve');

const inDays = (days: number) => Timestamp.fromMillis(Date.now() + days * 86_400_000);
const member = (displayName: string) => ({
  displayName,
  notifyExpiry: true,
  notifyChores: true,
  notifyUpkeep: true,
  joinedAt: serverTimestamp(),
});
const item = (over: Record<string, unknown> = {}) => ({
  name: 'Fresh milk',
  locationId: 'fridge',
  expiryDate: '2026-12-20',
  openedOn: null,
  daysGoodAfterOpening: null,
  visibility: 'shared',
  ownerId: null,
  status: 'active',
  finishedAt: null,
  finishedMonth: null,
  finishedBy: null,
  createdBy: 'bob',
  createdAt: serverTimestamp(),
  ...over,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-nook',
    firestore: {
      rules: readFileSync(resolve(__dirname, 'firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore() as unknown as Firestore;
    const now = Timestamp.now();
    await setDoc(doc(d, 'users/alice'), { displayName: 'Alice', theme: 'minimal', funExtras: null });
    await setDoc(doc(d, 'homes/h1'), { name: 'Family home', createdBy: 'alice', createdAt: now, memberIds: ['alice', 'bob'], ownerIds: ['alice'] });
    await setDoc(doc(d, 'homes/h1/members/alice'), { ...member('Alice'), joinedAt: now });
    await setDoc(doc(d, 'homes/h1/members/bob'), { ...member('Bob'), joinedAt: now });
    await setDoc(doc(d, 'homes/h1/locations/fridge'), { name: 'Fridge', kind: 'fridge', sort: 0 });
    await setDoc(doc(d, 'homes/h1/items/shared1'), { ...item(), createdAt: now });
    await setDoc(doc(d, 'homes/h1/items/alicePrivate'), { ...item({ name: 'Eye drops', visibility: 'private', ownerId: 'alice', createdBy: 'alice' }), createdAt: now });
    await setDoc(doc(d, 'homes/h1/chores/plants'), { title: 'Water the plants', assigneeId: 'bob', points: 10, repeatEveryDays: 3, nextDue: '2026-12-13', createdAt: now });
    await setDoc(doc(d, 'homes/h1/completions/aliceDone'), { choreId: 'plants', userId: 'alice', points: 10, completedOn: '2026-12-10', previousDue: '2026-12-10', createdAt: now });
    await setDoc(doc(d, 'homes/h2'), { name: 'Other home', createdBy: 'zed', createdAt: now, memberIds: ['zed'], ownerIds: ['zed'] });
    await setDoc(doc(d, 'invites/ABCD-EFGH'), { homeId: 'h1', createdBy: 'alice', expiresAt: inDays(7) });
    await setDoc(doc(d, 'invites/WXYZ-2345'), { homeId: 'h1', createdBy: 'alice', expiresAt: inDays(-1) });
    await setDoc(doc(d, 'invites/HJKM-NPQR'), { homeId: 'h2', createdBy: 'zed', expiresAt: inDays(7) });
  });
});

function joinBatch(d: Firestore, uid: string, home: string, invite: string | null, memberIds: string[]) {
  const b = writeBatch(d);
  b.update(doc(d, `homes/${home}`), { memberIds });
  b.set(doc(d, `homes/${home}/members/${uid}`), invite ? { ...member('Eve'), invite } : member('Eve'));
  return b.commit();
}

describe('profiles', () => {
  it('you can read and write your own profile', async () => {
    await assertSucceeds(getDoc(doc(alice(), 'users/alice')));
    await assertSucceeds(setDoc(doc(bob(), 'users/bob'), { displayName: 'Bob', theme: 'soda', funExtras: true }));
  });
  it('housemates cannot read your profile', async () => {
    await assertFails(getDoc(doc(bob(), 'users/alice')));
  });
  it('you can choose your lettering, from the ones there are', async () => {
    const bobs = { displayName: 'Bob', theme: 'soda', funExtras: null };
    for (const font of ['clean', 'classic', 'easy', 'rounded', null]) await assertSucceeds(setDoc(doc(bob(), 'users/bob'), { ...bobs, font }));
    for (const font of ['comic', 1, '']) await assertFails(setDoc(doc(bob(), 'users/bob'), { ...bobs, font }));
  });
  it('you can choose bigger words', async () => {
    const bobs = { displayName: 'Bob', theme: 'soda', funExtras: null, font: null };
    for (const textSize of ['large', 'xlarge', null]) await assertSucceeds(setDoc(doc(bob(), 'users/bob'), { ...bobs, textSize }));
    for (const textSize of ['huge', 2, '']) await assertFails(setDoc(doc(bob(), 'users/bob'), { ...bobs, textSize }));
  });
  it('rejects unknown themes and extra fields', async () => {
    await assertFails(setDoc(doc(bob(), 'users/bob'), { displayName: 'Bob', theme: 'neon', funExtras: null }));
    await assertFails(setDoc(doc(bob(), 'users/bob'), { displayName: 'Bob', theme: 'soda', funExtras: null, admin: true }));
  });
});

describe('creating a home', () => {
  it('works with yourself as the only owner and member', async () => {
    const d = eve();
    const b = writeBatch(d);
    b.set(doc(d, 'homes/new1'), { name: 'Eve flat', createdBy: 'eve', createdAt: serverTimestamp(), memberIds: ['eve'], ownerIds: ['eve'] });
    b.set(doc(d, 'homes/new1/members/eve'), member('Eve'));
    b.set(doc(d, 'homes/new1/locations/l1'), { name: 'Fridge', kind: 'fridge', sort: 0 });
    await assertSucceeds(b.commit());
  });
  it('cannot put other people in it', async () => {
    const d = eve();
    const b = writeBatch(d);
    b.set(doc(d, 'homes/new2'), { name: 'Trap', createdBy: 'eve', createdAt: serverTimestamp(), memberIds: ['eve', 'bob'], ownerIds: ['eve'] });
    b.set(doc(d, 'homes/new2/members/eve'), member('Eve'));
    await assertFails(b.commit());
  });
  it('cannot be written over an existing home', async () => {
    const d = eve();
    const b = writeBatch(d);
    b.set(doc(d, 'homes/h1'), { name: 'Mine now', createdBy: 'eve', createdAt: serverTimestamp(), memberIds: ['eve'], ownerIds: ['eve'] });
    b.set(doc(d, 'homes/h1/members/eve'), member('Eve'));
    await assertFails(b.commit());
  });
});

describe('outsiders', () => {
  it('cannot see a home or anything in it', async () => {
    await assertFails(getDoc(doc(eve(), 'homes/h1')));
    await assertFails(getDocs(collection(eve(), 'homes/h1/members')));
    await assertFails(getDocs(query(collection(eve(), 'homes/h1/items'), where('visibility', '==', 'shared'))));
    await assertFails(getDocs(collection(eve(), 'homes/h1/chores')));
    await assertFails(getDocs(collection(eve(), 'homes/h1/completions')));
  });
  it('can only list homes they are in', async () => {
    await assertSucceeds(getDocs(query(collection(bob(), 'homes'), where('memberIds', 'array-contains', 'bob'))));
    await assertFails(getDocs(collection(bob(), 'homes')));
  });
});

describe('private items', () => {
  it('housemates see shared items but not your private ones', async () => {
    await assertSucceeds(getDoc(doc(bob(), 'homes/h1/items/shared1')));
    await assertFails(getDoc(doc(bob(), 'homes/h1/items/alicePrivate')));
    await assertSucceeds(getDoc(doc(alice(), 'homes/h1/items/alicePrivate')));
  });
  it('queries must leave out other people’s private items', async () => {
    await assertSucceeds(getDocs(query(collection(bob(), 'homes/h1/items'), where('visibility', '==', 'shared'))));
    await assertSucceeds(getDocs(query(collection(bob(), 'homes/h1/items'), where('ownerId', '==', 'bob'))));
    await assertFails(getDocs(collection(bob(), 'homes/h1/items')));
  });
  it('you cannot make a private item in someone else’s name', async () => {
    await assertFails(setDoc(doc(bob(), 'homes/h1/items/x'), item({ visibility: 'private', ownerId: 'alice' })));
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/items/y'), item({ visibility: 'private', ownerId: 'bob' })));
  });
  it('you cannot take over a shared item', async () => {
    await assertFails(updateDoc(doc(bob(), 'homes/h1/items/shared1'), { visibility: 'private', ownerId: 'bob' }));
  });
  it('an item can say how much there is', async () => {
    await assertSucceeds(updateDoc(doc(bob(), 'homes/h1/items/shared1'), { quantity: '2 packs' }));
    await assertSucceeds(updateDoc(doc(bob(), 'homes/h1/items/shared1'), { quantity: null }));
    await assertFails(updateDoc(doc(bob(), 'homes/h1/items/shared1'), { quantity: 3 }));
    await assertFails(updateDoc(doc(bob(), 'homes/h1/items/shared1'), { quantity: 'x'.repeat(31) }));
  });
  it('you cannot touch someone else’s private item', async () => {
    await assertFails(updateDoc(doc(bob(), 'homes/h1/items/alicePrivate'), { name: 'Mine' }));
    await assertFails(deleteDoc(doc(bob(), 'homes/h1/items/alicePrivate')));
  });
  it('marking used records who and when', async () => {
    await assertSucceeds(updateDoc(doc(bob(), 'homes/h1/items/shared1'), { status: 'used', finishedBy: 'bob', finishedAt: serverTimestamp(), finishedMonth: '2026-12' }));
  });
  it('something used up can be put back, but not changed on the way', async () => {
    const ref = doc(bob(), 'homes/h1/items/shared1');
    await updateDoc(ref, { status: 'used', finishedBy: 'bob', finishedAt: serverTimestamp(), finishedMonth: '2026-12' });
    const back = { status: 'active', finishedBy: null, finishedAt: null, finishedMonth: null };
    await assertFails(updateDoc(ref, { ...back, name: 'Other' }));
    await assertFails(updateDoc(ref, { status: 'active' }));
    await assertFails(updateDoc(doc(eve(), 'homes/h1/items/shared1'), back));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/items/shared1'), back));
    await assertSucceeds(updateDoc(ref, { status: 'deleted', finishedBy: 'bob', finishedAt: serverTimestamp(), finishedMonth: '2026-12' }));
    await assertSucceeds(updateDoc(ref, back));
  });
  it('you cannot mark something used in someone else’s name', async () => {
    await assertFails(updateDoc(doc(bob(), 'homes/h1/items/shared1'), { status: 'binned', finishedBy: 'alice', finishedAt: serverTimestamp(), finishedMonth: '2026-12' }));
  });
});

describe('joining', () => {
  it('works with a valid invite code', async () => {
    await assertSucceeds(joinBatch(eve(), 'eve', 'h1', 'ABCD-EFGH', ['alice', 'bob', 'eve']));
  });
  it('fails with an expired code', async () => {
    await assertFails(joinBatch(eve(), 'eve', 'h1', 'WXYZ-2345', ['alice', 'bob', 'eve']));
  });
  it('fails with a code for a different home', async () => {
    await assertFails(joinBatch(eve(), 'eve', 'h1', 'HJKM-NPQR', ['alice', 'bob', 'eve']));
  });
  it('fails without a code', async () => {
    await assertFails(joinBatch(eve(), 'eve', 'h1', null, ['alice', 'bob', 'eve']));
    await assertFails(updateDoc(doc(eve(), 'homes/h1'), { memberIds: ['alice', 'bob', 'eve'] }));
  });
  it('a member cannot add someone else', async () => {
    await assertFails(updateDoc(doc(bob(), 'homes/h1'), { memberIds: ['alice', 'bob', 'eve'] }));
  });
});

describe('roles', () => {
  it('members cannot make themselves owners or rename the home', async () => {
    await assertFails(updateDoc(doc(bob(), 'homes/h1'), { ownerIds: ['alice', 'bob'] }));
    await assertFails(updateDoc(doc(bob(), 'homes/h1'), { name: 'Bob home' }));
  });
  it('owners can rename and add owners', async () => {
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1'), { name: 'Our home' }));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1'), { ownerIds: ['alice', 'bob'] }));
  });
  it('owners cannot make an outsider an owner, or leave no owners', async () => {
    await assertFails(updateDoc(doc(alice(), 'homes/h1'), { ownerIds: ['alice', 'eve'] }));
    await assertFails(updateDoc(doc(alice(), 'homes/h1'), { ownerIds: [] }));
  });
});

describe('leaving and removing', () => {
  const leave = (d: Firestore, uid: string, memberIds: string[], ownerIds: string[]) => {
    const b = writeBatch(d);
    b.update(doc(d, 'homes/h1'), { memberIds, ownerIds });
    b.delete(doc(d, `homes/h1/members/${uid}`));
    return b.commit();
  };
  it('a member can leave', async () => {
    await assertSucceeds(leave(bob(), 'bob', ['alice'], ['alice']));
  });
  it('the last owner cannot leave while others are still there', async () => {
    await assertFails(leave(alice(), 'alice', ['bob'], []));
  });
  it('an owner can leave once someone else is an owner', async () => {
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1'), { ownerIds: ['alice', 'bob'] }));
    await assertSucceeds(leave(alice(), 'alice', ['bob'], ['bob']));
  });
  it('owners can remove a member; members cannot remove anyone', async () => {
    await assertFails(leave(bob(), 'alice', ['bob'], []));
    await assertSucceeds(leave(alice(), 'bob', ['alice'], ['alice']));
  });
});

describe('member settings', () => {
  it('you can change your own reminders but not someone else’s', async () => {
    await assertSucceeds(updateDoc(doc(bob(), 'homes/h1/members/bob'), { notifyChores: false }));
    await assertFails(updateDoc(doc(bob(), 'homes/h1/members/alice'), { notifyChores: false }));
  });
});

describe('invites', () => {
  it('members can create a 7-day code', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'invites/QRST-UVWX'), { homeId: 'h1', createdBy: 'bob', expiresAt: inDays(7) }));
  });
  it('outsiders cannot create codes for a home', async () => {
    await assertFails(setDoc(doc(eve(), 'invites/QRST-UVWX'), { homeId: 'h1', createdBy: 'eve', expiresAt: inDays(7) }));
  });
  it('codes cannot last longer than 7 days, use other formats, or be overwritten', async () => {
    await assertFails(setDoc(doc(bob(), 'invites/QRST-UVWX'), { homeId: 'h1', createdBy: 'bob', expiresAt: inDays(30) }));
    await assertFails(setDoc(doc(bob(), 'invites/hello'), { homeId: 'h1', createdBy: 'bob', expiresAt: inDays(7) }));
    await assertFails(setDoc(doc(bob(), 'invites/WXYZ-2345'), { homeId: 'h1', createdBy: 'bob', expiresAt: inDays(7) }));
  });
  it('codes can be looked up but not listed', async () => {
    await assertSucceeds(getDoc(doc(eve(), 'invites/ABCD-EFGH')));
    await assertFails(getDocs(collection(eve(), 'invites')));
  });
});

describe('chores', () => {
  const done = (uid: string, points: number, previousDue: string | null = '2026-12-13') => ({
    choreId: 'plants', userId: uid, points, completedOn: '2026-12-13', previousDue, createdAt: serverTimestamp(),
  });
  it('completing records the chore’s points', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/completions/c1'), done('bob', 10)));
  });
  it('you cannot claim extra points or credit someone else', async () => {
    await assertFails(setDoc(doc(bob(), 'homes/h1/completions/c2'), done('bob', 100)));
    await assertFails(setDoc(doc(bob(), 'homes/h1/completions/c3'), done('alice', 10)));
  });
  it('you can only undo your own', async () => {
    await assertFails(deleteDoc(doc(bob(), 'homes/h1/completions/aliceDone')));
    await assertSucceeds(deleteDoc(doc(alice(), 'homes/h1/completions/aliceDone')));
  });
  it('chores can only be assigned to people in the home', async () => {
    await assertFails(updateDoc(doc(bob(), 'homes/h1/chores/plants'), { assigneeId: 'eve' }));
    await assertSucceeds(updateDoc(doc(bob(), 'homes/h1/chores/plants'), { assigneeId: 'alice' }));
  });
});

describe('shopping list', () => {
  const line = (over: Record<string, unknown> = {}) => ({
    name: 'Milk', quantity: '2', checked: false, addedBy: 'bob', addedAt: serverTimestamp(), checkedBy: null, checkedAt: null, ...over,
  });
  it('members add, tick, untick and remove lines', async () => {
    const d = bob();
    await assertSucceeds(setDoc(doc(d, 'homes/h1/listItems/l1'), line()));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/listItems/l1'), { checked: true, checkedBy: 'alice', checkedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(d, 'homes/h1/listItems/l1'), { checked: false, checkedBy: null, checkedAt: null }));
    const l1 = doc(alice(), 'homes/h1/listItems/l1');
    await assertFails(updateDoc(l1, { removedAt: 'now' }));
    await assertFails(updateDoc(doc(eve(), 'homes/h1/listItems/l1'), { removedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(l1, { removedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(l1, { removedAt: deleteField() }));
    await assertSucceeds(deleteDoc(l1));
  });
  it('outsiders cannot read or add to the list', async () => {
    await assertFails(getDocs(collection(eve(), 'homes/h1/listItems')));
    await assertFails(setDoc(doc(eve(), 'homes/h1/listItems/l2'), line({ addedBy: 'eve' })));
  });
  it('you cannot add in someone else’s name or tick for them', async () => {
    await assertFails(setDoc(doc(bob(), 'homes/h1/listItems/l3'), line({ addedBy: 'alice' })));
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/listItems/l4'), line()));
    await assertFails(updateDoc(doc(bob(), 'homes/h1/listItems/l4'), { checked: true, checkedBy: 'alice', checkedAt: serverTimestamp() }));
  });
});

describe('upkeep', () => {
  const job = (over: Record<string, unknown> = {}) => ({
    title: 'Service the aircon', kind: 'task', repeatEveryMonths: 3, nextDue: '2027-01-10', lastDone: null, notes: null, createdAt: serverTimestamp(), ...over,
  });
  it('members add and complete upkeep', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/upkeep/u1'), job()));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/upkeep/u1'), { lastDone: '2026-12-15', nextDue: '2027-03-15' }));
  });
  it('members keep a history, of a sensible length', async () => {
    const past = { id: 'a', doneOn: '2026-10-02', by: 'bob', costCents: 12000, note: 'CoolAir' };
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/upkeep/u7'), job({ history: [past] })));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/upkeep/u7'), { history: [past, past], lastDone: '2026-10-02' }));
    await assertFails(updateDoc(doc(alice(), 'homes/h1/upkeep/u7'), { history: 'lots' }));
    await assertFails(updateDoc(doc(alice(), 'homes/h1/upkeep/u7'), { history: Array(60).fill(past) }));
    await assertFails(updateDoc(doc(eve(), 'homes/h1/upkeep/u7'), { history: [] }));
  });
  it('outsiders cannot see upkeep', async () => {
    await assertFails(getDocs(collection(eve(), 'homes/h1/upkeep')));
  });
  it('warranties do not repeat, and fields are checked', async () => {
    await assertFails(setDoc(doc(bob(), 'homes/h1/upkeep/u2'), job({ kind: 'warranty', repeatEveryMonths: 12 })));
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/upkeep/u3'), job({ title: 'Fridge warranty', kind: 'warranty', repeatEveryMonths: null })));
    await assertFails(setDoc(doc(bob(), 'homes/h1/upkeep/u4'), job({ nextDue: 'soon' })));
  });
  it('repeats in days instead of months, never both', async () => {
    const days = { repeatEveryMonths: null, repeatEveryDays: 10 };
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/upkeep/u5'), job(days)));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/upkeep/u5'), { repeatEveryMonths: 1, repeatEveryDays: null }));
    for (const bad of [{ repeatEveryDays: 10 }, { ...days, repeatEveryDays: 0 }, { ...days, repeatEveryDays: 366 }, { ...days, repeatEveryDays: '10' }, { ...days, kind: 'warranty' }]) {
      await assertFails(setDoc(doc(bob(), 'homes/h1/upkeep/u6'), job(bad)));
    }
  });
});

describe('who owes whom', () => {
  const spend = (more: object = {}) => ({ billId: null, title: 'Rent', amountCents: 9000, paidBy: 'alice', paidOn: '2026-12-01', previousDue: null, createdBy: 'bob', createdAt: serverTimestamp(), splitWith: ['alice', 'bob'], settledBy: null, ...more });
  const payback = (more: object = {}) => ({ from: 'bob', to: 'alice', amountCents: 4500, paidOn: '2026-12-02', settledBy: null, createdBy: 'bob', createdAt: serverTimestamp(), ...more });

  it('only owners turn it on, and nothing else goes with it', async () => {
    await assertFails(updateDoc(doc(bob(), 'homes/h1'), { splitCosts: true }));
    await assertFails(updateDoc(doc(eve(), 'homes/h1'), { splitCosts: true }));
    await assertFails(updateDoc(doc(alice(), 'homes/h1'), { splitCosts: 'yes' }));
    await assertFails(updateDoc(doc(alice(), 'homes/h1'), { splitCosts: true, memberIds: ['alice', 'bob', 'eve'] }));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1'), { splitCosts: true }));
  });

  it('splits only between people who live there, and what’s settled is fixed', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/expenses/s1'), spend()));
    for (const bad of [{ splitWith: ['alice', 'eve'] }, { splitWith: [] }, { splitWith: 'bob' }, { settledBy: 'x' }, { settledBy: 5 }]) {
      await assertFails(setDoc(doc(bob(), 'homes/h1/expenses/s2'), spend(bad)));
    }
    await assertFails(updateDoc(doc(bob(), 'homes/h1/expenses/s1'), { splitWith: ['bob', 'eve'] }));
    await assertFails(updateDoc(doc(bob(), 'homes/h1/expenses/s1'), { settledBy: 7 }));
    await assertSucceeds(updateDoc(doc(bob(), 'homes/h1/expenses/s1'), { settledBy: 'p1' }));
    await assertFails(updateDoc(doc(bob(), 'homes/h1/expenses/s1'), { amountCents: 1 }));
    await assertFails(updateDoc(doc(bob(), 'homes/h1/expenses/s1'), { paidBy: 'bob' }));
    await assertFails(updateDoc(doc(bob(), 'homes/h1/expenses/s1'), { splitWith: ['bob'] }));
    await assertSucceeds(updateDoc(doc(bob(), 'homes/h1/expenses/s1'), { title: 'December rent' }));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/expenses/s1'), { settledBy: null }));
  });

  it('paybacks are between two people, and can’t be changed', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/settlements/p1'), payback()));
    for (const bad of [{ to: 'bob' }, { amountCents: 0 }, { amountCents: 1.5 }, { paidOn: 'today' }, { createdBy: 'alice' }, { settledBy: 'other' }, { note: 'x' }]) {
      await assertFails(setDoc(doc(bob(), 'homes/h1/settlements/p2'), payback(bad)));
    }
    await assertFails(updateDoc(doc(bob(), 'homes/h1/settlements/p1'), { amountCents: 1 }));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/settlements/p1'), { settledBy: 'p1' }));
    await assertFails(getDocs(collection(eve(), 'homes/h1/settlements')));
    await assertFails(setDoc(doc(eve(), 'homes/h1/settlements/p3'), payback({ createdBy: 'eve' })));
    await assertFails(deleteDoc(doc(eve(), 'homes/h1/settlements/p1')));
    await assertSucceeds(deleteDoc(doc(alice(), 'homes/h1/settlements/p1')));
  });
});

describe('bills and expenses', () => {
  const bill = (over: Record<string, unknown> = {}) => ({
    title: 'Internet', amountCents: 4990, payerId: 'bob', repeatEveryMonths: 1, nextDue: '2027-01-10', dueDay: 10, createdAt: serverTimestamp(), ...over,
  });
  const expense = (over: Record<string, unknown> = {}) => ({
    billId: null, title: 'Groceries', amountCents: 8645, paidBy: 'alice', paidOn: '2026-12-15', previousDue: null, createdBy: 'bob', createdAt: serverTimestamp(), ...over,
  });
  it('members add, edit, pay and delete bills', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/bills/b1'), bill()));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/bills/b1'), { nextDue: '2027-02-10' }));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/bills/b1'), { payerId: null, amountCents: null }));
    await assertSucceeds(deleteDoc(doc(alice(), 'homes/h1/bills/b1')));
  });
  it('bills can repeat in days', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/bills/b3'), bill({ repeatEveryMonths: null, repeatEveryDays: 14 })));
    await assertFails(setDoc(doc(bob(), 'homes/h1/bills/b4'), bill({ repeatEveryDays: 14 })));
    await assertFails(setDoc(doc(bob(), 'homes/h1/bills/b4'), bill({ repeatEveryMonths: null, repeatEveryDays: 400 })));
  });
  it('members record expenses, for anyone who lives there', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'homes/h1/expenses/e1'), expense()));
    await assertSucceeds(updateDoc(doc(alice(), 'homes/h1/expenses/e1'), { amountCents: 9000, paidBy: 'bob' }));
    await assertFails(updateDoc(doc(alice(), 'homes/h1/expenses/e1'), { createdBy: 'alice' }));
    await assertFails(updateDoc(doc(alice(), 'homes/h1/expenses/e1'), { paidBy: 'eve' }));
    await assertFails(setDoc(doc(bob(), 'homes/h1/expenses/e2'), expense({ paidBy: 'eve' })));
    await assertFails(setDoc(doc(bob(), 'homes/h1/expenses/e3'), expense({ createdBy: 'alice' })));
    await assertSucceeds(deleteDoc(doc(alice(), 'homes/h1/expenses/e1')));
  });
  it('outsiders can neither see nor add them', async () => {
    await assertFails(getDocs(collection(eve(), 'homes/h1/bills')));
    await assertFails(getDocs(collection(eve(), 'homes/h1/expenses')));
    await assertFails(setDoc(doc(eve(), 'homes/h1/bills/b2'), bill({ payerId: null })));
    await assertFails(setDoc(doc(eve(), 'homes/h1/expenses/e4'), expense({ createdBy: 'eve', paidBy: 'eve' })));
  });
  it('checks the fields', async () => {
    for (const bad of [{ amountCents: 0 }, { amountCents: 49.9 }, { payerId: 'eve' }, { nextDue: 'soon' }, { dueDay: 32 }, { repeatEveryMonths: 0 }, { title: ' ' }, { extra: 1 }]) {
      await assertFails(setDoc(doc(bob(), 'homes/h1/bills/bad'), bill(bad)));
    }
    for (const bad of [{ amountCents: -100 }, { amountCents: null }, { paidOn: null }, { title: '' }]) {
      await assertFails(setDoc(doc(bob(), 'homes/h1/expenses/bad'), expense(bad)));
    }
  });
  it('you can switch your own bill reminders, and nobody else’s', async () => {
    await assertSucceeds(updateDoc(doc(bob(), 'homes/h1/members/bob'), { notifyBills: false }));
    await assertFails(updateDoc(doc(bob(), 'homes/h1/members/bob'), { notifyBills: 'no' }));
    await assertFails(updateDoc(doc(alice(), 'homes/h1/members/bob'), { notifyBills: true }));
  });
});

describe('connected apps', () => {
  it('nobody can read or change connection codes or what was sent, not even their own', async () => {
    await env.withSecurityRulesDisabled(async (admin) => {
      await setDoc(doc(admin.firestore() as unknown as Firestore, 'users/bob/connections/lazy-ledger'), { code: 'secret' });
      await setDoc(doc(admin.firestore() as unknown as Firestore, 'homes/h1/ledgerSync/e1'), { uid: 'bob' });
    });
    for (const who of [alice(), bob(), eve()]) {
      await assertFails(getDoc(doc(who, 'users/bob/connections/lazy-ledger')));
      await assertFails(setDoc(doc(who, 'users/bob/connections/lazy-ledger'), { code: 'mine' }));
      await assertFails(getDoc(doc(who, 'homes/h1/ledgerSync/e1')));
      await assertFails(deleteDoc(doc(who, 'homes/h1/ledgerSync/e1')));
    }
  });
});

describe('notification devices', () => {
  const device = { token: 'fcm-token', platform: 'web', timeZone: 'Asia/Singapore', updatedAt: serverTimestamp() };
  it('you can register and remove your own devices', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'users/bob/devices/d1'), device));
    await assertSucceeds(getDoc(doc(bob(), 'users/bob/devices/d1')));
    await assertSucceeds(deleteDoc(doc(bob(), 'users/bob/devices/d1')));
  });
  it('nobody else can read or add your devices', async () => {
    await assertSucceeds(setDoc(doc(bob(), 'users/bob/devices/d2'), device));
    await assertFails(getDoc(doc(alice(), 'users/bob/devices/d2')));
    await assertFails(setDoc(doc(alice(), 'users/bob/devices/d3'), device));
  });
});
