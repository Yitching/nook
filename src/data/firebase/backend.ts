import { FirebaseError } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile as updateAuthProfile,
  type Auth,
} from 'firebase/auth';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  type Query,
  query,
  type QueryDocumentSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import { addDays, toDateOnly, today, type DateOnly } from '../../lib/dates';
import { monthStart } from '../../lib/progress';
import { randomInts } from '../../lib/random';
import { dueDayFor, nextBillDue } from '../../lib/bills';
import { balances, canPayBack, type SplitEntry } from '../../lib/split';
import type { SavedRepeat } from '../../lib/repeat';
import { changeRecord, readHistory, recordDone, removeRecord } from '../../lib/upkeepHistory';
import { isFontKey } from '../../theme/fonts';
import { isTextSize } from '../../theme/textSize';
import { isThemeKey } from '../../theme/tokens';
import { FriendlyError, LIST_CHANGED, NOT_OWED, SETTLED, type Backend, type ConnectedApps, type DeviceNotifications, type SignInMethods } from '../backend';
import type {
  Chore,
  ChoreCompletion,
  HomeSnapshot,
  HomeSummary,
  ChoreEdit,
  Item,
  ItemStatus,
  ItemEdit,
  ListItem,
  Location,
  Member,
  NewChore,
  NewItem,
  NewUpkeep,
  NewUpkeepRecord,
  Profile,
  ReminderSettings,
  Upkeep,
  Bill,
  Expense,
  NewBill,
  NewExpense,
  NewSettlement,
  Settlement,
} from '../types';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_DAYS = 7;
const DEFAULT_LOCATIONS = [
  { name: 'Fridge', kind: 'fridge', sort: 0 },
  { name: 'Freezer', kind: 'freezer', sort: 1 },
  { name: 'Pantry', kind: 'pantry', sort: 2 },
  { name: 'Bathroom', kind: 'bathroom', sort: 3 },
] as const;

const AUTH_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'That email and password don’t match.',
  'auth/wrong-password': 'That email and password don’t match.',
  'auth/user-not-found': 'That email and password don’t match.',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/missing-email': 'Enter your email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/email-already-in-use': 'There’s already an account with that email. Try signing in instead.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/password-does-not-meet-requirements': 'That password is too simple. Try a longer one.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/network-request-failed': 'Can’t reach the server. Check your connection and try again.',
  'auth/operation-not-allowed': 'Email and password sign-in isn’t turned on for this Firebase project yet.',
};

/** Turns Firebase errors into messages written for people. */
function friendly(e: unknown): Error {
  if (e instanceof FriendlyError) return e;
  if (e instanceof FirebaseError) {
    if (AUTH_MESSAGES[e.code]) return new FriendlyError(AUTH_MESSAGES[e.code]);
    if (e.code === 'permission-denied') return new FriendlyError('You don’t have access to that. Try refreshing.');
    if (e.code === 'unavailable') return new FriendlyError('Can’t reach the server. Check your connection and try again.');
  }
  return e instanceof Error ? e : new Error(String(e));
}

/** Accepts "abcd efgh", "ABCDEFGH" or "ABCD-EFGH". */
export function normaliseInviteCode(code: string): string {
  const letters = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return letters.length === 8 ? `${letters.slice(0, 4)}-${letters.slice(4)}` : letters;
}

function newInviteCode(): string {
  const chars = randomInts(8, INVITE_ALPHABET.length).map((i) => INVITE_ALPHABET[i]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}

const dateOf = (v: unknown): DateOnly | null => (v instanceof Timestamp ? toDateOnly(v.toDate()) : null);

/** A saved time in milliseconds. Missing on anything saved before it was kept. */
function ms(value: unknown): number | undefined {
  return value instanceof Timestamp ? value.toMillis() : undefined;
}

function toExpense(homeId: string, s: QueryDocumentSnapshot<DocumentData>): Expense {
  const r = s.data();
  return {
    id: s.id, homeId, billId: r.billId ?? null, title: r.title, amountCents: r.amountCents, paidBy: r.paidBy, paidOn: r.paidOn,
    splitWith: r.splitWith ?? null, settledBy: r.settledBy ?? null,
    at: ms(r.createdAt), addedBy: r.createdBy,
  };
}

function toSettlement(s: QueryDocumentSnapshot<DocumentData>): Settlement {
  const r = s.data();
  return { id: s.id, from: r.from, to: r.to, amountCents: r.amountCents, paidOn: r.paidOn, settledBy: r.settledBy ?? null, at: ms(r.createdAt), addedBy: r.createdBy };
}

function toItem(homeId: string, s: QueryDocumentSnapshot<DocumentData>): Item {
  const r = s.data({ serverTimestamps: 'estimate' });
  return {
    id: s.id,
    homeId,
    locationId: r.locationId ?? null,
    name: r.name,
    quantity: r.quantity ?? null,
    expiryDate: r.expiryDate ?? null,
    openedOn: r.openedOn ?? null,
    daysGoodAfterOpening: r.daysGoodAfterOpening ?? null,
    visibility: r.visibility,
    ownerId: r.ownerId ?? null,
    status: r.status,
    finishedOn: dateOf(r.finishedAt),
    finishedBy: r.finishedBy ?? null,
    at: ms(r.createdAt),
    addedBy: r.createdBy,
    finishedAt: ms(r.finishedAt),
  };
}

type HomeDoc = { name: string; memberIds: string[]; ownerIds: string[]; splitCosts?: boolean };

export class FirebaseBackend implements Backend {
  readonly mode = 'firebase' as const;
  readonly notifications: DeviceNotifications | null;
  readonly connections: ConnectedApps | null;
  private auth: Auth;
  private db: Firestore;

  constructor({ auth, db, notifications, connections }: {
    auth: Auth;
    db: Firestore;
    notifications?: DeviceNotifications | null;
    connections?: ConnectedApps | null;
  }) {
    this.auth = auth;
    this.db = db;
    this.notifications = notifications ?? null;
    this.connections = connections ?? null;
  }

  readonly signIn: SignInMethods = {
    kind: 'password',
    signIn: async (email, password) => {
      try {
        await signInWithEmailAndPassword(this.auth, email.trim(), password);
      } catch (e) {
        throw friendly(e);
      }
    },
    createAccount: async (name, email, password) => {
      const displayName = name.trim().slice(0, 40);
      if (!displayName) throw new FriendlyError('Tell us your name, so your housemates know who you are.');
      try {
        const { user } = await createUserWithEmailAndPassword(this.auth, email.trim(), password);
        await updateAuthProfile(user, { displayName });
        await setDoc(doc(this.db, 'users', user.uid), { displayName, theme: 'minimal', funExtras: null });
      } catch (e) {
        throw friendly(e);
      }
    },
    sendPasswordReset: async (email) => {
      try {
        await sendPasswordResetEmail(this.auth, email.trim());
      } catch (e) {
        // Don't reveal whether an account exists.
        if (e instanceof FirebaseError && e.code === 'auth/user-not-found') return;
        throw friendly(e);
      }
    },
  };

  private me(): string {
    const id = this.auth.currentUser?.uid;
    if (!id) throw new FriendlyError('Please sign in again.');
    return id;
  }

  private home(homeId: string) {
    return doc(this.db, 'homes', homeId);
  }

  private async readHome(homeId: string): Promise<HomeDoc> {
    const snap = await getDoc(this.home(homeId));
    if (!snap.exists()) throw new FriendlyError('That home is gone.');
    return snap.data() as HomeDoc;
  }

  private async wrap<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      throw friendly(e);
    }
  }

  async currentUserId() {
    await this.auth.authStateReady();
    return this.auth.currentUser?.uid ?? null;
  }

  onAuthChange(listener: () => void) {
    return onAuthStateChanged(this.auth, () => listener());
  }

  async signOut() {
    // Stop this device getting the last person's reminders.
    await this.notifications?.disable().catch(() => {});
    await signOut(this.auth);
  }

  // ---- profile ---------------------------------------------------------------

  getProfile(): Promise<Profile> {
    return this.wrap(async () => {
      const id = this.me();
      const ref = doc(this.db, 'users', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const r = snap.data();
        return {
          id,
          displayName: r.displayName,
          theme: isThemeKey(r.theme) ? r.theme : 'minimal',
          funExtras: typeof r.funExtras === 'boolean' ? r.funExtras : null,
          font: isFontKey(r.font) ? r.font : null,
          textSize: isTextSize(r.textSize) ? r.textSize : null,
        };
      }
      // First visit: start a profile from the account's name or email.
      const user = this.auth.currentUser;
      const fallback = (user?.displayName || user?.email?.split('@')[0] || 'Me').trim().slice(0, 40) || 'Me';
      const profile = { displayName: fallback, theme: 'minimal' as const, funExtras: null };
      await setDoc(ref, profile);
      return { id, ...profile, font: null, textSize: null };
    });
  }

  updateProfile(patch: Partial<Omit<Profile, 'id'>>) {
    return this.wrap(async () => {
      const id = this.me();
      const current = await this.getProfile();
      const next = {
        displayName: (patch.displayName ?? current.displayName).trim().slice(0, 40),
        theme: patch.theme ?? current.theme,
        funExtras: patch.funExtras !== undefined ? patch.funExtras : current.funExtras,
        font: patch.font !== undefined ? patch.font : current.font,
        textSize: patch.textSize !== undefined ? patch.textSize : current.textSize,
      };
      if (!next.displayName) throw new FriendlyError('Your name can’t be empty.');
      const batch = writeBatch(this.db);
      batch.set(doc(this.db, 'users', id), next);
      // Housemates read your name from each home's member list.
      if (next.displayName !== current.displayName) {
        const homes = await getDocs(query(collection(this.db, 'homes'), where('memberIds', 'array-contains', id)));
        homes.forEach((h) => batch.update(doc(this.db, 'homes', h.id, 'members', id), { displayName: next.displayName }));
      }
      await batch.commit();
    });
  }

  // ---- homes -----------------------------------------------------------------

  listHomes(): Promise<HomeSummary[]> {
    return this.wrap(async () => {
      const me = this.me();
      const homes = await getDocs(query(collection(this.db, 'homes'), where('memberIds', 'array-contains', me)));
      const summaries = await Promise.all(
        homes.docs.map(async (h) => {
          const home = h.data() as HomeDoc;
          const members = await getDocs(collection(this.db, 'homes', h.id, 'members'));
          const names = new Map(members.docs.map((m) => [m.id, m.data().displayName as string]));
          return {
            id: h.id,
            name: home.name,
            myRole: home.ownerIds.includes(me) ? ('owner' as const) : ('member' as const),
            memberNames: home.memberIds.map((u) => (u === me ? 'You' : names.get(u) ?? 'Someone')),
          };
        }),
      );
      return summaries.sort((a, b) => a.name.localeCompare(b.name));
    });
  }

  createHome(name: string) {
    return this.wrap(async () => {
      const me = this.me();
      const homeName = name.trim().slice(0, 60);
      if (!homeName) throw new FriendlyError('Give your home a name.');
      const profile = await this.getProfile();
      const ref = doc(collection(this.db, 'homes'));
      const batch = writeBatch(this.db);
      batch.set(ref, { name: homeName, createdBy: me, createdAt: serverTimestamp(), memberIds: [me], ownerIds: [me] });
      batch.set(doc(ref, 'members', me), {
        displayName: profile.displayName,
        notifyExpiry: true,
        notifyChores: true,
        notifyUpkeep: true,
        joinedAt: serverTimestamp(),
      });
      for (const l of DEFAULT_LOCATIONS) batch.set(doc(collection(ref, 'locations')), { ...l });
      await batch.commit();
      return ref.id;
    });
  }

  joinHome(rawCode: string) {
    return this.wrap(async () => {
      const me = this.me();
      const code = normaliseInviteCode(rawCode);
      const wrong = new FriendlyError('That invite code is wrong or has expired.');
      if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) throw wrong;
      const invite = await getDoc(doc(this.db, 'invites', code));
      if (!invite.exists()) throw wrong;
      const { homeId, expiresAt } = invite.data() as { homeId: string; expiresAt: Timestamp };
      if (expiresAt.toMillis() <= Date.now()) throw wrong;

      // Already in it? Outsiders can't read a home, so a refusal means "not yet".
      try {
        const home = await getDoc(this.home(homeId));
        if (home.exists() && (home.data() as HomeDoc).memberIds.includes(me)) return homeId;
      } catch (e) {
        if (!(e instanceof FirebaseError && e.code === 'permission-denied')) throw e;
      }

      const profile = await this.getProfile();
      const batch = writeBatch(this.db);
      batch.update(this.home(homeId), { memberIds: arrayUnion(me) });
      batch.set(doc(this.db, 'homes', homeId, 'members', me), {
        displayName: profile.displayName,
        notifyExpiry: true,
        notifyChores: true,
        notifyUpkeep: true,
        joinedAt: serverTimestamp(),
        invite: code,
      });
      try {
        await batch.commit();
      } catch (e) {
        if (e instanceof FirebaseError && e.code === 'permission-denied') throw wrong;
        throw e;
      }
      return homeId;
    });
  }

  leaveHome(homeId: string) {
    return this.wrap(async () => {
      const me = this.me();
      const home = await this.readHome(homeId);
      if (!home.memberIds.includes(me)) throw new FriendlyError('You are not in this home.');
      const otherOwners = home.ownerIds.filter((u) => u !== me);
      const others = home.memberIds.filter((u) => u !== me);
      if (home.ownerIds.includes(me) && otherOwners.length === 0 && others.length > 0) {
        throw new FriendlyError('Make someone else an owner before you leave.');
      }
      const batch = writeBatch(this.db);
      batch.update(this.home(homeId), { memberIds: arrayRemove(me), ownerIds: arrayRemove(me) });
      batch.delete(doc(this.db, 'homes', homeId, 'members', me));
      await batch.commit();
    });
  }

  renameHome(homeId: string, name: string) {
    return this.wrap(async () => {
      const homeName = name.trim().slice(0, 60);
      if (!homeName) throw new FriendlyError('Give your home a name.');
      const home = await this.readHome(homeId);
      if (!home.ownerIds.includes(this.me())) throw new FriendlyError('Only owners can rename the home.');
      await updateDoc(this.home(homeId), { name: homeName });
    });
  }

  setSplitCosts(homeId: string, on: boolean) {
    return this.wrap(async () => {
      const home = await this.readHome(homeId);
      if (!home.ownerIds.includes(this.me())) throw new FriendlyError('Only owners can change this.');
      await updateDoc(this.home(homeId), { splitCosts: on });
    });
  }

  createInvite(homeId: string) {
    return this.wrap(async () => {
      const me = this.me();
      // A little under 7 days, so a phone clock that runs fast still passes the rule.
      const expiresAt = Timestamp.fromMillis(Date.now() + INVITE_DAYS * 86_400_000 - 5 * 60_000);
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = newInviteCode();
        try {
          // The rules allow creating a code but never overwriting one, so a clash is refused.
          await setDoc(doc(this.db, 'invites', code), { homeId, createdBy: me, expiresAt });
          return code;
        } catch (e) {
          if (!(e instanceof FirebaseError && e.code === 'permission-denied')) throw e;
        }
      }
      throw new FriendlyError('Couldn’t make an invite code. Try again.');
    });
  }

  updateMyReminders(homeId: string, patch: ReminderSettings) {
    return this.wrap(async () => {
      const change: Record<string, boolean> = {};
      if (patch.notifyExpiry !== undefined) change.notifyExpiry = patch.notifyExpiry;
      if (patch.notifyChores !== undefined) change.notifyChores = patch.notifyChores;
      if (patch.notifyUpkeep !== undefined) change.notifyUpkeep = patch.notifyUpkeep;
      if (patch.notifyBills !== undefined) change.notifyBills = patch.notifyBills;
      await updateDoc(doc(this.db, 'homes', homeId, 'members', this.me()), change);
    });
  }

  // ---- one home ----------------------------------------------------------------

  /** The queries behind one home's snapshot, shared by loadHome and watchHome. */
  private homeQueries(homeId: string) {
    const me = this.me();
    const thisMonth = monthStart(today());
    const month = thisMonth.slice(0, 7);
    const since = monthStart(addDays(thisMonth, -1));
    const sub = (name: string) => collection(this.db, 'homes', homeId, name);
    const items = sub('items');
    const shared = where('visibility', '==', 'shared');
    const mine = [where('ownerId', '==', me), where('visibility', '==', 'private')] as const;
    // The rules only let you read shared items and your own private ones, so
    // each query says which it is asking for. Equality filters only, so no
    // extra indexes are needed.
    return {
      members: sub('members') as Query,
      locations: query(sub('locations'), orderBy('sort')),
      items: [
        query(items, shared, where('status', '==', 'active')),
        query(items, shared, where('finishedMonth', '==', month)),
        query(items, shared, where('finishedMonth', '==', since.slice(0, 7))),
        query(items, ...mine, where('status', '==', 'active')),
        query(items, ...mine, where('finishedMonth', '==', month)),
        query(items, ...mine, where('finishedMonth', '==', since.slice(0, 7))),
      ],
      chores: query(sub('chores'), orderBy('createdAt')),
      completions: query(sub('completions'), where('completedOn', '>=', since)),
      listItems: query(sub('listItems'), orderBy('addedAt')),
      upkeep: query(sub('upkeep'), orderBy('createdAt')),
      bills: query(sub('bills'), orderBy('createdAt')),
      expenses: query(sub('expenses'), where('paidOn', '>=', since)),
      // Only split expenses have settledBy, so this is just the ones that still count.
      openSplits: query(sub('expenses'), where('settledBy', '==', null)),
      openPaybacks: query(sub('settlements'), where('settledBy', '==', null)),
      recentPaybacks: query(sub('settlements'), where('paidOn', '>=', since)),
    };
  }

  loadHome(homeId: string): Promise<HomeSnapshot> {
    return this.wrap(async () => {
      const q = this.homeQueries(homeId);
      const [home, members, locations, itemSnaps, chores, completions, listItems, upkeep, money, split] = await Promise.all([
        this.readHome(homeId),
        getDocs(q.members),
        getDocs(q.locations),
        Promise.all(q.items.map((i) => getDocs(i))),
        getDocs(q.chores),
        getDocs(q.completions),
        getDocs(q.listItems),
        getDocs(q.upkeep),
        // The app can be newer than the published rules. Everything else should still work then.
        Promise.all([getDocs(q.bills), getDocs(q.expenses)]).catch((e) => {
          if (e instanceof FirebaseError && e.code === 'permission-denied') return null;
          throw e;
        }),
        Promise.all([getDocs(q.openSplits), getDocs(q.openPaybacks), getDocs(q.recentPaybacks)]).catch((e) => {
          if (e instanceof FirebaseError && e.code === 'permission-denied') return null;
          throw e;
        }),
      ]);

      const memberDocs = new Map(members.docs.map((m) => [m.id, m.data()]));
      return {
        members: home.memberIds
          .filter((u) => memberDocs.has(u))
          .map((u): Member => {
            const m = memberDocs.get(u)!;
            return {
              userId: u,
              displayName: m.displayName,
              role: home.ownerIds.includes(u) ? 'owner' : 'member',
              notifyExpiry: m.notifyExpiry,
              notifyChores: m.notifyChores,
              notifyUpkeep: m.notifyUpkeep,
              // Added later, so older member lists don't have it.
              notifyBills: m.notifyBills !== false,
            };
          }),
        locations: locations.docs.map((l): Location => ({ id: l.id, name: l.data().name, kind: l.data().kind })),
        items: itemSnaps.flatMap((s) => s.docs.map((d) => toItem(homeId, d))),
        chores: chores.docs.map((c): Chore => {
          const r = c.data();
          return {
            id: c.id,
            homeId,
            title: r.title,
            assigneeId: r.assigneeId ?? null,
            points: r.points,
            repeatEveryDays: r.repeatEveryDays ?? null,
            nextDue: r.nextDue ?? null,
          };
        }),
        completions: completions.docs.map((c): ChoreCompletion => {
          const r = c.data();
          return { id: c.id, choreId: r.choreId, userId: r.userId, points: r.points, completedOn: r.completedOn, at: ms(r.createdAt) };
        }),
        listItems: listItems.docs.filter((l) => !l.data({ serverTimestamps: 'estimate' }).removedAt).map((l): ListItem => {
          const r = l.data();
          return {
            id: l.id,
            name: r.name,
            quantity: r.quantity ?? null,
            checked: r.checked === true,
            addedBy: r.addedBy,
            checkedBy: r.checkedBy ?? null,
            at: ms(r.addedAt),
            checkedAt: ms(r.checkedAt),
          };
        }),
        upkeep: upkeep.docs.map((u): Upkeep => {
          const r = u.data();
          return {
            id: u.id,
            homeId,
            title: r.title,
            kind: r.kind,
            repeatEveryMonths: r.repeatEveryMonths ?? null,
            repeatEveryDays: r.repeatEveryDays ?? null,
            nextDue: r.nextDue ?? null,
            lastDone: r.lastDone ?? null,
            notes: r.notes ?? null,
            history: readHistory(r.history, r.lastDone ?? null),
          };
        }),
        bills: (money?.[0].docs ?? []).map((b): Bill => {
          const r = b.data();
          return {
            id: b.id,
            homeId,
            title: r.title,
            amountCents: r.amountCents ?? null,
            payerId: r.payerId ?? null,
            repeatEveryMonths: r.repeatEveryMonths ?? null,
            repeatEveryDays: r.repeatEveryDays ?? null,
            nextDue: r.nextDue ?? null,
            dueDay: r.dueDay,
          };
        }),
        expenses: (money?.[1].docs ?? []).map((e) => toExpense(homeId, e)),
        splitCosts: split !== null && home.splitCosts === true,
        openSplits: (split?.[0].docs ?? []).map((e) => toExpense(homeId, e)),
        settlements: [...new Map([...(split?.[1].docs ?? []), ...(split?.[2].docs ?? [])].map((p) => [p.id, toSettlement(p)])).values()],
        billsReady: money !== null,
      };
    });
  }

  watchHome(homeId: string, onChange: () => void): () => void {
    if (!this.auth.currentUser) return () => {};
    const q = this.homeQueries(homeId);
    const targets: (Query | DocumentReference)[] = [
      this.home(homeId),
      q.members,
      q.locations,
      ...q.items,
      q.chores,
      q.completions,
      q.listItems,
      q.upkeep,
      q.bills,
      q.expenses,
      q.openSplits,
      q.openPaybacks,
    ];
    // Each listener reports the current state straight away; only later
    // reports are changes.
    const unsubscribes = targets.map((target) => {
      let first = true;
      const next = () => {
        if (first) {
          first = false;
          return;
        }
        onChange();
      };
      // After leaving a home the listeners lose access; that's expected.
      const ignore = () => {};
      return target.type === 'document'
        ? onSnapshot(target as DocumentReference, next, ignore)
        : onSnapshot(target as Query, next, ignore);
    });
    return () => unsubscribes.forEach((u) => u());
  }

  // ---- shopping list -----------------------------------------------------------

  addListItem(homeId: string, name: string, quantity: string | null) {
    return this.wrap(async () => {
      const clean = name.trim().slice(0, 80);
      if (!clean) throw new FriendlyError('Type what you need.');
      const line = await addDoc(collection(this.db, 'homes', homeId, 'listItems'), {
        name: clean,
        quantity: quantity?.trim().slice(0, 30) || null,
        checked: false,
        addedBy: this.me(),
        addedAt: serverTimestamp(),
        checkedBy: null,
        checkedAt: null,
      });
      return line.id;
    });
  }

  updateListItem(homeId: string, listItemId: string, name: string, quantity: string | null) {
    return this.wrap(async () => {
      const clean = name.trim().slice(0, 80);
      if (!clean) throw new FriendlyError('Type what you need.');
      const ref = doc(this.db, 'homes', homeId, 'listItems', listItemId);
      if (!(await getDoc(ref)).exists()) throw new FriendlyError('That item is gone from the list.');
      await updateDoc(ref, { name: clean, quantity: quantity?.trim().slice(0, 30) || null });
    });
  }

  setListItemChecked(homeId: string, listItemId: string, checked: boolean) {
    return this.wrap(async () => {
      await updateDoc(
        doc(this.db, 'homes', homeId, 'listItems', listItemId),
        checked
          ? { checked: true, checkedBy: this.me(), checkedAt: serverTimestamp() }
          : { checked: false, checkedBy: null, checkedAt: null },
      );
    });
  }

  deleteListItem(homeId: string, listItemId: string) {
    return this.wrap(() => deleteDoc(doc(this.db, 'homes', homeId, 'listItems', listItemId)));
  }

  removeListItems(homeId: string, ids: string[]) {
    return this.wrap(async () => {
      const lines = collection(this.db, 'homes', homeId, 'listItems');
      await this.inBatches(ids, (batch, id) => batch.update(doc(lines, id), { removedAt: serverTimestamp() }));
      await this.clearOldLines(homeId);
    });
  }

  /** What was taken off the list before yesterday can go for good. If that fails, the next time will do. */
  private async clearOldLines(homeId: string) {
    const lines = collection(this.db, 'homes', homeId, 'listItems');
    const old = await getDocs(query(lines, where('removedAt', '<', Timestamp.fromMillis(Date.now() - 86_400_000)))).catch(() => null);
    await this.inBatches(old?.docs ?? [], (batch, d) => batch.delete(d.ref)).catch(() => {});
  }

  restoreListItems(homeId: string, ids: string[]) {
    return this.wrap(() => this.inBatches(ids, (batch, id) => batch.update(doc(this.db, 'homes', homeId, 'listItems', id), { removedAt: deleteField() })));
  }

  /** A batch holds up to 500 writes. */
  private async inBatches<T>(all: T[], write: (batch: WriteBatch, one: T) => void): Promise<void> {
    for (let i = 0; i < all.length; i += 450) {
      const batch = writeBatch(this.db);
      all.slice(i, i + 450).forEach((one) => write(batch, one));
      await batch.commit();
    }
  }

  // ---- upkeep and warranties -----------------------------------------------------

  addUpkeep(homeId: string, input: NewUpkeep) {
    return this.wrap(async () => {
      const title = input.title.trim().slice(0, 80);
      if (!title) throw new FriendlyError('Give it a name.');
      const added = await addDoc(collection(this.db, 'homes', homeId, 'upkeep'), {
        title,
        kind: input.kind,
        repeatEveryMonths: input.kind === 'task' ? input.repeatEveryMonths : null,
        repeatEveryDays: input.kind === 'task' ? (input.repeatEveryDays ?? null) : null,
        nextDue: input.nextDue,
        lastDone: null,
        notes: input.notes?.trim().slice(0, 500) || null,
        createdAt: serverTimestamp(),
      });
      return added.id;
    });
  }

  updateUpkeep(homeId: string, upkeepId: string, input: NewUpkeep) {
    return this.wrap(async () => {
      const title = input.title.trim().slice(0, 80);
      if (!title) throw new FriendlyError('Give it a name.');
      const ref = doc(this.db, 'homes', homeId, 'upkeep', upkeepId);
      if (!(await getDoc(ref)).exists()) throw new FriendlyError('That job is gone.');
      await updateDoc(ref, {
        title,
        kind: input.kind,
        repeatEveryMonths: input.kind === 'task' ? input.repeatEveryMonths : null,
        repeatEveryDays: input.kind === 'task' ? (input.repeatEveryDays ?? null) : null,
        nextDue: input.nextDue,
        notes: input.notes?.trim().slice(0, 500) || null,
      });
    });
  }

  private changeUpkeep(homeId: string, upkeepId: string, change: (job: Pick<Upkeep, 'repeatEveryMonths' | 'repeatEveryDays' | 'nextDue' | 'lastDone' | 'history'>) => Pick<Upkeep, 'nextDue' | 'lastDone' | 'history'>) {
    return this.wrap(async () => {
      const ref = doc(this.db, 'homes', homeId, 'upkeep', upkeepId);
      await runTransaction(this.db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new FriendlyError('That job is gone.');
        const r = snap.data();
        const lastDone = r.lastDone ?? null;
        tx.update(ref, change({ repeatEveryMonths: r.repeatEveryMonths ?? null, repeatEveryDays: r.repeatEveryDays ?? null, nextDue: r.nextDue ?? null, lastDone, history: readHistory(r.history, lastDone) }));
      });
    });
  }

  completeUpkeep(homeId: string, upkeepId: string, record: NewUpkeepRecord) {
    const id = doc(collection(this.db, 'homes', homeId, 'upkeep')).id;
    return this.changeUpkeep(homeId, upkeepId, (job) => recordDone(job, id, record, Date.now()));
  }

  updateUpkeepRecord(homeId: string, upkeepId: string, recordId: string, record: NewUpkeepRecord) {
    return this.changeUpkeep(homeId, upkeepId, (job) => changeRecord(job, recordId, record));
  }

  deleteUpkeepRecord(homeId: string, upkeepId: string, recordId: string) {
    return this.changeUpkeep(homeId, upkeepId, (job) => removeRecord(job, recordId));
  }

  deleteUpkeep(homeId: string, upkeepId: string) {
    return this.wrap(() => deleteDoc(doc(this.db, 'homes', homeId, 'upkeep', upkeepId)));
  }

  restoreUpkeep(homeId: string, upkeep: Upkeep) {
    return this.wrap(async () => {
      const ref = doc(this.db, 'homes', homeId, 'upkeep', upkeep.id);
      const { title, kind, repeatEveryMonths, repeatEveryDays = null, nextDue, lastDone, notes, history } = upkeep;
      if ((await getDoc(ref)).exists()) await updateDoc(ref, { nextDue, lastDone, history });
      else await setDoc(ref, { title, kind, repeatEveryMonths, repeatEveryDays, nextDue, lastDone, notes, history, createdAt: serverTimestamp() });
    });
  }

  // ---- bills and expenses ----------------------------------------------------------

  private billDetails(input: NewBill) {
    const title = input.title.trim().slice(0, 80);
    if (!title) throw new FriendlyError('Give it a name.');
    return { title, amountCents: input.amountCents, payerId: input.payerId, repeatEveryMonths: input.repeatEveryMonths, repeatEveryDays: input.repeatEveryDays ?? null, nextDue: input.nextDue };
  }

  private expenseDetails(input: NewExpense) {
    const title = input.title.trim().slice(0, 80);
    if (!title) throw new FriendlyError('Give it a name.');
    return { title, amountCents: input.amountCents, paidBy: input.paidBy, paidOn: input.paidOn };
  }

  addBill(homeId: string, input: NewBill) {
    return this.wrap(async () => {
      const added = await addDoc(collection(this.db, 'homes', homeId, 'bills'), {
        ...this.billDetails(input),
        dueDay: dueDayFor(input.nextDue),
        createdAt: serverTimestamp(),
      });
      return added.id;
    });
  }

  updateBill(homeId: string, billId: string, input: NewBill) {
    return this.wrap(async () => {
      const details = this.billDetails(input);
      const ref = doc(this.db, 'homes', homeId, 'bills', billId);
      await runTransaction(this.db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new FriendlyError('That bill is gone.');
        const before = snap.data();
        tx.update(ref, { ...details, dueDay: dueDayFor(input.nextDue, { nextDue: before.nextDue ?? null, dueDay: before.dueDay, repeatEveryDays: before.repeatEveryDays }) });
      });
    });
  }

  deleteBill(homeId: string, billId: string) {
    return this.wrap(() => deleteDoc(doc(this.db, 'homes', homeId, 'bills', billId)));
  }

  payBill(homeId: string, billId: string, payment: Omit<NewExpense, 'title'>, due?: DateOnly | null) {
    return this.wrap(async () => {
      const billRef = doc(this.db, 'homes', homeId, 'bills', billId);
      const paidRef = doc(collection(this.db, 'homes', homeId, 'expenses'));
      await runTransaction(this.db, async (tx) => {
        const snap = await tx.get(billRef);
        if (!snap.exists()) throw new FriendlyError('That bill is gone.');
        const b = snap.data();
        if (!b.nextDue) throw new FriendlyError('That bill is already paid.');
        if (due && due !== b.nextDue) throw new FriendlyError('Someone has just paid or changed this bill. Go back and check it.');
        tx.set(paidRef, {
          ...this.expenseDetails({ ...payment, title: b.title }),
          ...(payment.splitWith ? { splitWith: payment.splitWith, settledBy: null } : null),
          billId,
          previousDue: b.nextDue,
          createdBy: this.me(),
          createdAt: serverTimestamp(),
        });
        tx.update(billRef, { nextDue: nextBillDue(b.nextDue, b as SavedRepeat, b.dueDay) });
      });
      this.connections?.expensesChanged(homeId);
      return paidRef.id;
    });
  }

  addExpense(homeId: string, input: NewExpense) {
    return this.wrap(async () => {
      const added = await addDoc(collection(this.db, 'homes', homeId, 'expenses'), {
        ...this.expenseDetails(input),
        ...(input.splitWith ? { splitWith: input.splitWith, settledBy: null } : null),
        billId: null,
        previousDue: null,
        createdBy: this.me(),
        createdAt: serverTimestamp(),
      });
      this.connections?.expensesChanged(homeId);
      return added.id;
    });
  }

  updateExpense(homeId: string, expenseId: string, input: NewExpense) {
    return this.wrap(async () => {
      const details = this.expenseDetails(input);
      const ref = doc(this.db, 'homes', homeId, 'expenses', expenseId);
      await runTransaction(this.db, async (tx) => {
        const was = (await tx.get(ref)).data();
        if (!was) throw new FriendlyError('That expense is gone.');
        if (was.settledBy) {
          if (was.amountCents !== details.amountCents || was.paidBy !== details.paidBy) throw new FriendlyError(SETTLED);
          tx.update(ref, details);
        } else if (input.splitWith === undefined) tx.update(ref, details);
        else tx.update(ref, { ...details, ...(input.splitWith ? { splitWith: input.splitWith, settledBy: null } : { splitWith: deleteField(), settledBy: deleteField() }) });
      });
      this.connections?.expensesChanged(homeId);
    });
  }

  settleUp(homeId: string, { from, to, amountCents, paidOn }: NewSettlement) {
    return this.wrap(async () => {
      const paybacks = collection(this.db, 'homes', homeId, 'settlements');
      const ref = doc(paybacks);
      const open = where('settledBy', '==', null);
      const [e, p] = await Promise.all([getDocs(query(collection(this.db, 'homes', homeId, 'expenses'), open)), getDocs(query(paybacks, open))]);
      const refs = [...e.docs, ...p.docs].map((d) => d.ref);
      await runTransaction(this.db, async (tx) => {
        // Too many to settle in one go still adds up; they just stay open.
        const few = refs.length <= 450;
        // Read again, so nothing changed a moment ago is settled at its old amount.
        const now = few ? (await Promise.all(refs.map((r) => tx.get(r)))).filter((d) => d.exists() && d.data().settledBy === null) : [...e.docs, ...p.docs];
        const split = now.filter((d) => d.ref.parent.id === 'expenses').map((d) => d.data() as SplitEntry);
        const paid = now.filter((d) => d.ref.parent.id === 'settlements').map((d) => d.data() as NewSettlement);
        if (!canPayBack(balances(split, paid), { from, to, amountCents })) throw new FriendlyError(NOT_OWED);
        const square = few && balances(split, [...paid, { from, to, amountCents }]).size === 0;
        if (square) for (const d of now) tx.update(d.ref, { settledBy: ref.id });
        tx.set(ref, { from, to, amountCents, paidOn, settledBy: square ? ref.id : null, createdBy: this.me(), createdAt: serverTimestamp() });
      });
      return ref.id;
    });
  }

  undoSettleUp(homeId: string, settlementId: string) {
    return this.wrap(async () => {
      const by = where('settledBy', '==', settlementId);
      const [e, p] = await Promise.all(['expenses', 'settlements'].map((name) => getDocs(query(collection(this.db, 'homes', homeId, name), by))));
      const batch = writeBatch(this.db);
      for (const d of [...e.docs, ...p.docs]) if (d.id !== settlementId) batch.update(d.ref, { settledBy: null });
      batch.delete(doc(this.db, 'homes', homeId, 'settlements', settlementId));
      await batch.commit();
    });
  }

  deleteExpense(homeId: string, expenseId: string) {
    return this.wrap(async () => {
      const ref = doc(this.db, 'homes', homeId, 'expenses', expenseId);
      await runTransaction(this.db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const { billId, previousDue } = snap.data();
        if (billId && previousDue) {
          const billRef = doc(this.db, 'homes', homeId, 'bills', billId);
          const bill = await tx.get(billRef);
          const b = bill.data();
          // Only the latest payment: the bill still sits where that payment moved it.
          if (b && (b.nextDue ?? null) === nextBillDue(previousDue, b as SavedRepeat, b.dueDay)) {
            tx.update(billRef, { nextDue: previousDue });
          }
        }
        tx.delete(ref);
      });
      this.connections?.expensesChanged(homeId);
    });
  }

  private newItem(input: NewItem) {
    const me = this.me();
    return {
      name: input.name.trim().slice(0, 80),
      ...(input.quantity?.trim() ? { quantity: input.quantity.trim().slice(0, 30) } : null),
      locationId: input.locationId,
      expiryDate: input.expiryDate,
      openedOn: input.openedOn,
      daysGoodAfterOpening: input.daysGoodAfterOpening,
      visibility: input.private ? 'private' : 'shared',
      ownerId: input.private ? me : null,
      status: 'active',
      finishedAt: null,
      finishedMonth: null,
      finishedBy: null,
      createdBy: me,
      createdAt: serverTimestamp(),
    };
  }

  addItem(homeId: string, input: NewItem) {
    return this.wrap(async () => (await addDoc(collection(this.db, 'homes', homeId, 'items'), this.newItem(input))).id);
  }

  putAway(homeId: string, items: NewItem[], listItemIds: string[]) {
    return this.wrap(async () => {
      if (items.length + listItemIds.length > 500) throw new FriendlyError('That’s a lot at once. Put some away first, then the rest.');
      const stock = collection(this.db, 'homes', homeId, 'items');
      const lines = listItemIds.map((id) => doc(this.db, 'homes', homeId, 'listItems', id));
      const added = items.map((item) => ({ ref: doc(stock), data: this.newItem(item) }));
      if (lines.length) {
        // All or nothing, so closing the app halfway can't leave some in Stock and everything still on the list.
        await runTransaction(this.db, async (tx) => {
          const now = await Promise.all(lines.map((l) => tx.get(l)));
          // Someone else has put these away already.
          if (now.some((l) => !l.exists() || l.data().removedAt)) throw new FriendlyError(LIST_CHANGED);
          for (const { ref, data } of added) tx.set(ref, data);
          for (const l of lines) tx.update(l, { removedAt: serverTimestamp() });
        });
        void this.clearOldLines(homeId);
      } else {
        const batch = writeBatch(this.db);
        for (const { ref, data } of added) batch.set(ref, data);
        await batch.commit();
      }
      return added.map(({ ref }) => ref.id);
    });
  }

  undoPutAway(homeId: string, itemIds: string[], listItemIds: string[]) {
    return this.wrap(async () => {
      const batch = writeBatch(this.db);
      for (const id of itemIds) batch.delete(doc(this.db, 'homes', homeId, 'items', id));
      for (const id of listItemIds) batch.update(doc(this.db, 'homes', homeId, 'listItems', id), { removedAt: deleteField() });
      await batch.commit();
    });
  }

  updateItem(homeId: string, itemId: string, input: ItemEdit) {
    return this.wrap(async () => {
      const name = input.name.trim().slice(0, 80);
      if (!name) throw new FriendlyError('Give it a name.');
      const ref = doc(this.db, 'homes', homeId, 'items', itemId);
      // Someone may have used it up or deleted it while you were editing.
      await runTransaction(this.db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists() || snap.data().status !== 'active') throw new FriendlyError('That item is gone.');
        tx.update(ref, {
          name,
          ...(input.quantity !== undefined ? { quantity: input.quantity?.trim().slice(0, 30) || null } : null),
          locationId: input.locationId,
          expiryDate: input.expiryDate,
          openedOn: input.openedOn,
          daysGoodAfterOpening: input.daysGoodAfterOpening,
        });
      });
    });
  }

  finishItem(homeId: string, itemId: string, how: Exclude<ItemStatus, 'active'>) {
    return this.wrap(async () => {
      await updateDoc(doc(this.db, 'homes', homeId, 'items', itemId), {
        status: how,
        finishedAt: serverTimestamp(),
        finishedMonth: today().slice(0, 7),
        finishedBy: this.me(),
      });
    });
  }

  deleteItem(homeId: string, itemId: string) {
    return this.wrap(() => deleteDoc(doc(this.db, 'homes', homeId, 'items', itemId)));
  }

  restoreItem(homeId: string, item: Item) {
    return this.wrap(async () => {
      const me = this.me();
      const ref = doc(this.db, 'homes', homeId, 'items', item.id);
      const back = { status: 'active', finishedAt: null, finishedMonth: null, finishedBy: null };
      if ((await this.itemExists(ref))) return updateDoc(ref, back);
      const { name, quantity, locationId, expiryDate, openedOn, daysGoodAfterOpening, visibility, ownerId } = item;
      await setDoc(ref, {
        name, ...(quantity ? { quantity } : null), locationId, expiryDate, openedOn, daysGoodAfterOpening, visibility, ownerId, ...back,
        createdBy: me, createdAt: serverTimestamp(),
      });
    });
  }

  /** The rules refuse to read an item that isn't there, which means the same as "no". */
  private async itemExists(ref: DocumentReference): Promise<boolean> {
    try {
      return (await getDoc(ref)).exists();
    } catch (e) {
      if (e instanceof FirebaseError && e.code === 'permission-denied') return false;
      throw e;
    }
  }

  addChore(homeId: string, input: NewChore) {
    return this.wrap(async () => {
      const added = await addDoc(collection(this.db, 'homes', homeId, 'chores'), {
        title: input.title.trim().slice(0, 80),
        assigneeId: input.assigneeId,
        points: input.points,
        repeatEveryDays: input.repeatEveryDays,
        nextDue: input.nextDue ?? today(),
        createdAt: serverTimestamp(),
      });
      return added.id;
    });
  }

  updateChore(homeId: string, choreId: string, input: ChoreEdit) {
    return this.wrap(async () => {
      const title = input.title.trim().slice(0, 80);
      if (!title) throw new FriendlyError('Give it a name.');
      const ref = doc(this.db, 'homes', homeId, 'chores', choreId);
      if (!(await getDoc(ref)).exists()) throw new FriendlyError('That chore is gone.');
      await updateDoc(ref, {
        title,
        assigneeId: input.assigneeId,
        points: input.points,
        repeatEveryDays: input.repeatEveryDays,
        nextDue: input.nextDue,
      });
    });
  }

  /** Points already earned from it stay. */
  deleteChore(homeId: string, choreId: string) {
    return this.wrap(() => deleteDoc(doc(this.db, 'homes', homeId, 'chores', choreId)));
  }

  completeChore(homeId: string, choreId: string) {
    return this.wrap(async () => {
      const me = this.me();
      const choreRef = doc(this.db, 'homes', homeId, 'chores', choreId);
      const doneRef = doc(collection(this.db, 'homes', homeId, 'completions'));
      await runTransaction(this.db, async (tx) => {
        const chore = await tx.get(choreRef);
        if (!chore.exists()) throw new FriendlyError('That chore is gone.');
        const c = chore.data();
        tx.set(doneRef, {
          choreId,
          userId: me,
          points: c.points,
          completedOn: today(),
          previousDue: c.nextDue ?? null,
          createdAt: serverTimestamp(),
        });
        tx.update(choreRef, { nextDue: c.repeatEveryDays ? addDays(today(), c.repeatEveryDays) : null });
      });
      return doneRef.id;
    });
  }

  uncompleteChore(homeId: string, completionId: string) {
    return this.wrap(async () => {
      const me = this.me();
      const doneRef = doc(this.db, 'homes', homeId, 'completions', completionId);
      await runTransaction(this.db, async (tx) => {
        const done = await tx.get(doneRef);
        if (!done.exists() || done.data().userId !== me) throw new FriendlyError('You can only undo your own chores.');
        const choreRef = doc(this.db, 'homes', homeId, 'chores', done.data().choreId);
        const chore = await tx.get(choreRef);
        if (chore.exists()) tx.update(choreRef, { nextDue: done.data().previousDue ?? null });
        tx.delete(doneRef);
      });
    });
  }
}
