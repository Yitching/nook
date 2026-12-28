import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays, today } from '../src/lib/dates';
import { FirebaseBackend } from '../src/data/firebase/backend';
import { buildDigests, dateIn, sendDigests, sendTest, type Sender } from './reminders';

// The morning reminder job, run against the emulators with a fake sender.
// Use `npm run test:firebase`, which sets FIRESTORE_EMULATOR_HOST for the Admin SDK.

const run = Date.now().toString(36);
const apps: FirebaseApp[] = [];
const adminApp = initializeAdminApp({ projectId: 'demo-nook' }, `admin-${run}`);
const adminDb = getAdminFirestore(adminApp);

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
  return { backend, auth, db, signIn, email: `${name}-${run}@example.com`, uid: () => auth.currentUser!.uid };
}

const alice = person('remind-alice');
const bob = person('remind-bob');
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

function fakeSender(gone: string[] = []) {
  const sent: { token: string; data: Record<string, string> }[] = [];
  const sender: Sender = {
    async send(message) {
      if (gone.includes(message.token)) throw Object.assign(new Error('gone'), { code: 'messaging/registration-token-not-registered' });
      sent.push({ token: message.token, data: message.webpush.data });
      return 'ok';
    },
  };
  return { sender, sent };
}

async function addDevice(p: typeof alice, id: string, token: string) {
  await setDoc(doc(p.db, 'users', p.uid(), 'devices', id), { token, platform: 'web', timeZone: zone, updatedAt: serverTimestamp() });
}

beforeAll(async () => {
  await alice.signIn.createAccount('Alice', alice.email, 'correct horse');
  await bob.signIn.createAccount('Bob', bob.email, 'battery staple');
  const homeId = await alice.backend.createHome(`Flat ${run}`);
  await bob.backend.joinHome(await alice.backend.createInvite(homeId));

  const t = today();
  const item = { locationId: null, openedOn: null, daysGoodAfterOpening: null };
  await alice.backend.addItem(homeId, { ...item, name: 'Milk', expiryDate: addDays(t, 1), private: false });
  await alice.backend.addItem(homeId, { ...item, name: 'Rice', expiryDate: addDays(t, 60), private: false });
  for (let i = 0; i < 2; i++) await alice.backend.addItem(homeId, { ...item, name: 'Tofu', expiryDate: addDays(t, 2), private: true });
  await bob.backend.addItem(homeId, { ...item, name: 'Bob’s yoghurt', expiryDate: t, private: true });
  await alice.backend.addChore(homeId, { title: 'Take out the bins', assigneeId: alice.uid(), points: 1, repeatEveryDays: 7 });
  await alice.backend.addUpkeep(homeId, { title: 'Fridge', kind: 'warranty', repeatEveryMonths: null, nextDue: addDays(t, 7), notes: null });
  await alice.backend.addUpkeep(homeId, { title: 'Service the aircon', kind: 'task', repeatEveryMonths: 6, nextDue: addDays(t, 2), notes: null });

  await alice.backend.addBill(homeId, { title: 'Internet', amountCents: 4990, payerId: alice.uid(), repeatEveryMonths: 1, nextDue: addDays(t, 1) });
  await alice.backend.addBill(homeId, { title: 'Water', amountCents: null, payerId: null, repeatEveryMonths: 1, nextDue: addDays(t, -2) });
  await alice.backend.addBill(homeId, { title: 'Forgotten', amountCents: null, payerId: null, repeatEveryMonths: 1, nextDue: addDays(t, -8) });
  await alice.backend.addBill(homeId, { title: 'Insurance', amountCents: null, payerId: null, repeatEveryMonths: 12, nextDue: addDays(t, 4) });

  await addDevice(alice, 'alice-phone', `alice-token-${run}`);
  await addDevice(bob, 'bob-laptop', `bob-token-${run}`);
  await addDevice(bob, 'bob-old', `bob-gone-${run}`);
  // Bob only wants expiry reminders.
  await bob.backend.updateMyReminders(homeId, { notifyChores: false, notifyUpkeep: false });
});

afterAll(async () => {
  await Promise.all(apps.map((a) => deleteApp(a)));
  await deleteAdminApp(adminApp);
});

describe('morning reminders', () => {
  it('works out the date in each person’s time zone', () => {
    const now = new Date('2026-03-01T23:30:00Z');
    expect(dateIn('Asia/Singapore', now)).toBe('2026-03-02');
    expect(dateIn('America/New_York', now)).toBe('2026-03-01');
    expect(dateIn('Not/AZone', now)).toBe('2026-03-01');
  });

  it('builds a digest per device from each person’s settings', async () => {
    const digests = await buildDigests(adminDb, new Date());
    const forAlice = digests.filter((d) => d.uid === alice.uid());
    const forBob = digests.filter((d) => d.uid === bob.uid());
    expect(forAlice).toHaveLength(1);
    expect(forAlice[0].title).toBe(`nook · Flat ${run}`);
    expect(forAlice[0].body).toContain('Use soon: Milk (tomorrow)');
    // Two of the same, going off the same day, are said once.
    expect(forAlice[0].body).toMatch(/2 × Tofu \(/);
    expect(forAlice[0].body.match(/Tofu/g)).toHaveLength(1);
    expect(forAlice[0].body).not.toContain('Rice');
    // Bob's private yoghurt is his alone.
    expect(forAlice[0].body).not.toContain('yoghurt');
    expect(forAlice[0].body).toContain('Your chores: Take out the bins');
    expect(forAlice[0].body).toContain('Fridge warranty ends in 7 days');
    expect(forAlice[0].body).toContain('Service the aircon in 2 days');

    expect(forAlice[0].body).toMatch(/Bills: Water \(overdue\), Internet \$49\.90 \(tomorrow\)$/);

    expect(forBob).toHaveLength(2);
    // Internet is Alice's to pay; Water is anyone's.
    expect(forBob[0].body).toMatch(/Bills: Water \(overdue\)$/);
    expect(forBob[0].body).toContain('Use soon: Bob’s yoghurt (today), Milk (tomorrow)');
    expect(forBob[0].body).not.toContain('chores');
    expect(forBob[0].body).not.toContain('Upkeep');
  });

  it('sends them and forgets devices that have gone', async () => {
    const digests = (await buildDigests(adminDb, new Date())).filter((d) => d.uid === alice.uid() || d.uid === bob.uid());
    const { sender, sent } = fakeSender([`bob-gone-${run}`]);
    const result = await sendDigests(adminDb, sender, digests);
    expect(result).toEqual({ sent: 2, removed: 1, failed: [] });
    expect(sent.map((s) => s.token).sort()).toEqual([`alice-token-${run}`, `bob-token-${run}`]);
    expect(sent[0].data.tag).toBe('nook-morning');
    expect((await getDoc(doc(bob.db, 'users', bob.uid(), 'devices', 'bob-old'))).exists()).toBe(false);
    expect((await getDoc(doc(bob.db, 'users', bob.uid(), 'devices', 'bob-laptop'))).exists()).toBe(true);
  });

  it('sends one person their real reminder as a test', async () => {
    const { sender, sent } = fakeSender();
    expect(await sendTest(adminDb, sender, alice.uid())).toEqual({ sent: 1, removed: 0, failed: [] });
    expect(sent[0].token).toBe(`alice-token-${run}`);
    expect(sent[0].data.title).toBe(`nook · Flat ${run}`);
    expect(sent[0].data.body).toContain('Use soon: Milk (tomorrow)');
    expect(sent[0].data.body).not.toContain('yoghurt');
  });

  it('says so in a test when nothing is due', async () => {
    const homeId = (await bob.backend.listHomes())[0].id;
    await bob.backend.updateMyReminders(homeId, { notifyExpiry: false, notifyBills: false });
    const { sender, sent } = fakeSender();
    expect(await sendTest(adminDb, sender, bob.uid())).toEqual({ sent: 1, removed: 0, failed: [] });
    expect(sent[0].data.body).toContain('Nothing needs a reminder today');
  });
});
