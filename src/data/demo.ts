import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays, addMonths, today, type DateOnly } from '../lib/dates';
import { dueDayFor, nextBillDue } from '../lib/bills';
import { changeRecord, readHistory, recordDone, removeRecord } from '../lib/upkeepHistory';
import { monthStart } from '../lib/progress';
import { balances, canPayBack } from '../lib/split';
import { FriendlyError, LIST_CHANGED, NOT_OWED, SETTLED, type Backend, type DeviceNotifications, type SignInMethods } from './backend';
import type {
  Bill,
  Expense,
  NewBill,
  NewExpense,
  NewSettlement,
  Settlement,
  Chore,
  ChoreCompletion,
  HomeSnapshot,
  HomeSummary,
  Item,
  ItemStatus,
  ChoreEdit,
  ItemEdit,
  ListItem,
  Location,
  NewChore,
  NewItem,
  NewUpkeep,
  NewUpkeepRecord,
  Profile,
  ReminderSettings,
  Role,
  Upkeep,
} from './types';

/**
 * A backend that lives on the device, filled with sample data, so nook can be
 * tried without a server. It follows the same visibility rules as the real
 * one: private items only show to their owner.
 */

// Bumped when the shape of the saved data changes, so old demo data is replaced.
const STORAGE_KEY = 'nook-demo-v3';
const ME = 'u-you';

type MembershipRow = {
  homeId: string;
  userId: string;
  role: Role;
  leftAt: string | null;
  notifyExpiry: boolean;
  notifyChores: boolean;
  notifyUpkeep: boolean;
  notifyBills: boolean;
};

type DemoState = {
  signedIn: boolean;
  profiles: Record<string, Profile>;
  homes: { id: string; name: string; splitCosts?: boolean }[];
  memberships: MembershipRow[];
  invites: { code: string; homeId: string; expiresOn: DateOnly }[];
  locations: (Location & { homeId: string })[];
  items: Item[];
  chores: Chore[];
  completions: (ChoreCompletion & { homeId: string; previousDue: DateOnly | null })[];
  listItems: (ListItem & { homeId: string; removed?: boolean })[];
  upkeep: Upkeep[];
  bills: Bill[];
  expenses: (Expense & { previousDue: DateOnly | null })[];
  /** Added later, so saved demo data may not have it. */
  settlements?: (Settlement & { homeId: string })[];
};

let counter = 0;
const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function membership(homeId: string, userId: string, role: Role): MembershipRow {
  return { homeId, userId, role, leftAt: null, notifyExpiry: true, notifyChores: true, notifyUpkeep: true, notifyBills: true };
}

function defaultLocations(homeId: string): (Location & { homeId: string })[] {
  return [
    { id: `${homeId}-fridge`, homeId, name: 'Fridge', kind: 'fridge' },
    { id: `${homeId}-freezer`, homeId, name: 'Freezer', kind: 'freezer' },
    { id: `${homeId}-pantry`, homeId, name: 'Pantry', kind: 'pantry' },
    { id: `${homeId}-bathroom`, homeId, name: 'Bathroom', kind: 'bathroom' },
  ];
}

export function seedDemoState(t: DateOnly = today()): DemoState {
  const family = 'h-family';
  const alvin = 'h-alvin';
  const item = (homeId: string, loc: string, name: string, extra: Partial<Item> = {}): Item => ({
    id: newId('i'),
    homeId,
    locationId: `${homeId}-${loc}`,
    name,
    expiryDate: null,
    openedOn: null,
    daysGoodAfterOpening: null,
    quantity: null,
    visibility: 'shared',
    ownerId: null,
    status: 'active',
    finishedOn: null,
    finishedBy: null,
    ...extra,
  });

  const month = monthStart(t);
  const clampToMonth = (d: DateOnly) => (d < month ? month : d);
  const finished: Item[] = [
    'Bread', 'Bananas', 'Eggs', 'Cheddar', 'Carrots', 'Tofu', 'Apples', 'Butter',
    'Ham', 'Grapes', 'Pasta sauce', 'Bok choy', 'Orange juice', 'Hummus',
  ].map((name, i) =>
    item(family, ['Bread', 'Bananas'].includes(name) ? 'pantry' : 'fridge', name, {
      status: 'used',
      finishedOn: clampToMonth(addDays(t, -((i % 9) + 1))),
      finishedBy: i % 2 ? 'u-mum' : 'u-dad',
    }),
  );
  finished.push(
    item(family, 'fridge', 'Coriander', { status: 'binned', finishedOn: clampToMonth(addDays(t, -4)), finishedBy: 'u-mum' }),
    item(family, 'fridge', 'Cream', { status: 'binned', finishedOn: clampToMonth(addDays(t, -2)), finishedBy: 'u-dad' }),
  );

  const chores: Chore[] = [
    { id: 'c-plants', homeId: family, title: 'Water the plants', assigneeId: ME, points: 10, repeatEveryDays: 3, nextDue: t },
    { id: 'c-recycling', homeId: family, title: 'Take out the recycling', assigneeId: 'u-dad', points: 15, repeatEveryDays: 7, nextDue: t },
    { id: 'c-fridge', homeId: family, title: 'Wipe down the fridge shelves', assigneeId: 'u-mum', points: 10, repeatEveryDays: 14, nextDue: addDays(t, 2) },
    { id: 'c-wifi', homeId: alvin, title: 'Set up the wifi', assigneeId: 'u-alvin', points: 10, repeatEveryDays: null, nextDue: t },
  ];

  const done = (choreId: string, userId: string, points: number, daysAgo: number): DemoState['completions'][number] => ({
    id: newId('cc'),
    homeId: family,
    choreId,
    userId,
    points,
    completedOn: addDays(t, -daysAgo),
    previousDue: null,
  });
  const completions = [
    // Your last five days in a row, for a 5-day streak.
    done('c-plants', ME, 10, 1), done('c-plants', ME, 10, 2), done('c-fridge', ME, 10, 3),
    done('c-recycling', ME, 15, 4), done('c-plants', ME, 10, 5),
    done('c-recycling', ME, 15, 7), done('c-plants', ME, 15, 8), done('c-fridge', ME, 10, 9),
    ...Array.from({ length: 12 }, (_, i) => done('c-fridge', 'u-mum', 10, (i % 11) + 1)),
    ...Array.from({ length: 4 }, (_, i) => done('c-recycling', 'u-dad', 15, i * 2 + 1)),
  ];

  const line = (homeId: string, name: string, addedBy: string, quantity: string | null = null): ListItem & { homeId: string } => ({
    id: newId('l'),
    homeId,
    name,
    quantity,
    checked: false,
    addedBy,
    checkedBy: null,
  });
  const job = (homeId: string, title: string, extra: Partial<Upkeep>): Upkeep => ({
    id: newId('u'),
    homeId,
    title,
    kind: 'task',
    repeatEveryMonths: null,
    nextDue: null,
    lastDone: null,
    notes: null, history: [],
    ...extra,
  });

  const bill = (homeId: string, title: string, amountCents: number | null, payerId: string | null, nextDue: DateOnly, repeatEveryMonths = 1): Bill => ({
    id: newId('b'),
    homeId,
    title,
    amountCents,
    payerId,
    repeatEveryMonths,
    nextDue,
    dueDay: dueDayFor(nextDue),
  });
  const spent = (title: string, amountCents: number, paidBy: string, paidOn: DateOnly) => ({
    id: newId('e'),
    homeId: family,
    billId: null,
    title,
    amountCents,
    paidBy,
    paidOn,
    splitWith: null,
    settledBy: null,
    previousDue: null,
  });
  const lastMonth = monthStart(addDays(month, -1));

  // Something for "Since you last looked". Counted from midnight, so it's the same all day.
  const ago = (hours: number) => new Date(`${t}T00:00:00`).getTime() - hours * 3_600_000;
  completions.filter((x) => x.userId === 'u-mum')[0].at = ago(20);
  completions.filter((x) => x.userId === 'u-dad')[0].at = ago(22);

  return {
    signedIn: true,
    profiles: {
      [ME]: { id: ME, displayName: 'You', theme: 'minimal', funExtras: null, font: null, textSize: null },
      'u-mum': { id: 'u-mum', displayName: 'Mum', theme: 'minimal', funExtras: null, font: null, textSize: null },
      'u-dad': { id: 'u-dad', displayName: 'Dad', theme: 'minimal', funExtras: null, font: null, textSize: null },
      'u-alvin': { id: 'u-alvin', displayName: 'Alvin', theme: 'soda', funExtras: null, font: null, textSize: null },
    },
    homes: [
      { id: family, name: 'Family home' },
      { id: alvin, name: 'Home with Alvin' },
    ],
    memberships: [
      membership(family, ME, 'owner'),
      membership(family, 'u-mum', 'member'),
      membership(family, 'u-dad', 'member'),
      membership(alvin, ME, 'owner'),
      membership(alvin, 'u-alvin', 'member'),
    ],
    invites: [],
    locations: [...defaultLocations(family), ...defaultLocations(alvin)],
    items: [
      item(family, 'fridge', 'Leftover curry', { expiryDate: addDays(t, -1) }),
      item(family, 'fridge', 'Baby spinach', { expiryDate: t }),
      item(family, 'fridge', 'Fresh milk', { expiryDate: addDays(t, 5), openedOn: addDays(t, -3), daysGoodAfterOpening: 4 }),
      item(family, 'fridge', 'Greek yoghurt', { expiryDate: addDays(t, 3) }),
      item(family, 'bathroom', 'Sunscreen SPF 50', { expiryDate: addDays(t, 600), openedOn: addDays(t, -359), daysGoodAfterOpening: 365 }),
      item(family, 'bathroom', 'Eye drops', { openedOn: addDays(t, -14), daysGoodAfterOpening: 28, visibility: 'private', ownerId: ME }),
      item(family, 'bathroom', "Mum's hand cream", { expiryDate: addDays(t, 2), visibility: 'private', ownerId: 'u-mum' }),
      item(family, 'freezer', 'Frozen dumplings', { expiryDate: addDays(t, 60) }),
      item(family, 'pantry', 'Light soy sauce', { openedOn: addDays(t, -40), daysGoodAfterOpening: 182 }),
      item(family, 'pantry', 'Basmati rice', { expiryDate: addDays(t, 320) }),
      ...finished,
      item(alvin, 'fridge', 'Oat milk', { expiryDate: addDays(t, 2) }),
      item(alvin, 'fridge', 'Eggs', { expiryDate: addDays(t, 9) }),
    ],
    chores,
    completions,
    listItems: [
      { ...line(family, 'Eggs', 'u-mum', '10'), at: ago(3) },
      line(family, 'Bread', 'u-dad'),
      line(family, 'Bananas', ME, '1 bunch'),
      { ...line(family, 'Dish soap', 'u-mum'), checked: true, checkedBy: 'u-dad' },
      line(alvin, 'Coffee beans', 'u-alvin'),
    ],
    upkeep: [
      job(family, 'Service the aircon', { repeatEveryMonths: 3, nextDue: addDays(t, 5), lastDone: addMonths(addDays(t, 5), -3), history: [
        { id: 'r-1', doneOn: addMonths(addDays(t, 5), -3), by: 'u-dad', costCents: 12000, note: 'CoolAir, topped up the gas' },
        { id: 'r-2', doneOn: addMonths(addDays(t, 5), -6), by: ME, costCents: 8000, note: 'CoolAir' },
        { id: 'r-3', doneOn: addMonths(addDays(t, 5), -9), by: 'u-dad', costCents: 8000, note: null },
        { id: 'r-4', doneOn: addMonths(addDays(t, 5), -12), by: 'u-mum', costCents: null, note: null },
      ] }),
      job(family, 'Change the water filter', { repeatEveryMonths: 6, nextDue: addDays(t, 40) }),
      job(family, 'Fridge warranty', { kind: 'warranty', nextDue: addDays(t, 21), notes: 'Receipt is in the kitchen drawer.' }),
      job(alvin, 'Washing machine warranty', { kind: 'warranty', nextDue: addMonths(t, 20) }),
    ],
    bills: [
      bill(family, 'Internet', 4990, ME, addDays(t, 1)),
      bill(family, 'Electricity & water', null, 'u-dad', addDays(t, 6)),
      bill(family, 'Netflix', 2298, 'u-mum', addDays(t, 18)),
      bill(family, 'Home insurance', 32000, 'u-dad', addDays(t, 75), 12),
    ],
    expenses: [
      { ...spent('Groceries', 8645, 'u-mum', clampToMonth(addDays(t, -1))), at: ago(21), addedBy: 'u-mum' },
      spent('New kettle', 5990, ME, clampToMonth(addDays(t, -3))),
      spent('Dinner takeaway', 4250, 'u-dad', clampToMonth(addDays(t, -6))),
      spent('Groceries', 9210, 'u-mum', addDays(lastMonth, 9)),
      spent('Light bulbs', 1890, 'u-dad', addDays(lastMonth, 14)),
    ],
  };
}

export class DemoBackend implements Backend {
  readonly mode = 'demo' as const;
  readonly notifications: DeviceNotifications | null = null;
  readonly connections = null;
  private state: DemoState | null = null;
  private listeners = new Set<() => void>();

  private async load(): Promise<DemoState> {
    if (this.state) return this.state;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      this.state = raw ? (JSON.parse(raw) as DemoState) : seedDemoState();
    } catch {
      this.state = seedDemoState();
    }
    return this.state;
  }

  private async save() {
    if (this.state) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  private async mutate<T>(fn: (s: DemoState) => T): Promise<T> {
    const s = await this.load();
    const result = fn(s);
    await this.save();
    return result;
  }

  private activeMembership(s: DemoState, homeId: string) {
    return s.memberships.find((m) => m.homeId === homeId && m.userId === ME && !m.leftAt);
  }

  private requireMember(s: DemoState, homeId: string) {
    const m = this.activeMembership(s, homeId);
    if (!m) throw new FriendlyError("You're not in that home any more.");
    return m;
  }

  private canSee(item: Item) {
    return item.visibility === 'shared' || item.ownerId === ME;
  }

  /** Starts the demo again with fresh sample data. */
  async reset() {
    this.state = seedDemoState();
    await this.save();
    this.listeners.forEach((l) => l());
  }

  async currentUserId() {
    const s = await this.load();
    return s.signedIn ? ME : null;
  }

  onAuthChange(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  readonly signIn: SignInMethods = {
    kind: 'demo',
    start: async () => {
      await this.mutate((s) => {
        s.signedIn = true;
      });
      this.listeners.forEach((l) => l());
    },
  };

  async signOut() {
    await this.mutate((s) => {
      s.signedIn = false;
    });
    this.listeners.forEach((l) => l());
  }

  async getProfile() {
    const s = await this.load();
    return { ...s.profiles[ME] };
  }

  async updateProfile(patch: Partial<Omit<Profile, 'id'>>) {
    await this.mutate((s) => {
      s.profiles[ME] = { ...s.profiles[ME], ...patch };
    });
  }

  async listHomes(): Promise<HomeSummary[]> {
    const s = await this.load();
    return s.memberships
      .filter((m) => m.userId === ME && !m.leftAt)
      .map((m) => {
        const home = s.homes.find((h) => h.id === m.homeId)!;
        const memberNames = s.memberships
          .filter((o) => o.homeId === m.homeId && !o.leftAt)
          .map((o) => (o.userId === ME ? 'You' : s.profiles[o.userId]?.displayName ?? 'Someone'));
        return { id: home.id, name: home.name, myRole: m.role, memberNames };
      });
  }

  async createHome(name: string) {
    return this.mutate((s) => {
      const id = newId('h');
      s.homes.push({ id, name: name.trim() });
      s.memberships.push(membership(id, ME, 'owner'));
      s.locations.push(...defaultLocations(id));
      return id;
    });
  }

  async joinHome(code: string) {
    return this.mutate((s) => {
      const clean = code.trim().toUpperCase();
      const invite = s.invites.find((i) => i.code === clean && i.expiresOn >= today());
      if (!invite) throw new FriendlyError('That invite code is wrong or has expired.');
      const existing = s.memberships.find((m) => m.homeId === invite.homeId && m.userId === ME);
      if (existing && !existing.leftAt) throw new FriendlyError("You're already in that home.");
      if (existing) existing.leftAt = null;
      else s.memberships.push(membership(invite.homeId, ME, 'member'));
      return invite.homeId;
    });
  }

  async leaveHome(homeId: string) {
    await this.mutate((s) => {
      const me = this.requireMember(s, homeId);
      const others = s.memberships.filter((m) => m.homeId === homeId && !m.leftAt && m.userId !== ME);
      if (me.role === 'owner' && others.length > 0 && !others.some((m) => m.role === 'owner')) {
        throw new FriendlyError('Make someone else an owner before you leave.');
      }
      me.leftAt = new Date().toISOString();
    });
  }

  async renameHome(homeId: string, name: string) {
    await this.mutate((s) => {
      const me = this.requireMember(s, homeId);
      if (me.role !== 'owner') throw new FriendlyError('Only owners can rename a home.');
      const home = s.homes.find((h) => h.id === homeId);
      if (home) home.name = name.trim();
    });
  }

  async setSplitCosts(homeId: string, on: boolean) {
    await this.mutate((s) => {
      if (this.requireMember(s, homeId).role !== 'owner') throw new FriendlyError('Only owners can change this.');
      s.homes.find((h) => h.id === homeId)!.splitCosts = on;
    });
  }

  async createInvite(homeId: string) {
    return this.mutate((s) => {
      this.requireMember(s, homeId);
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const pick = () => alphabet[Math.floor(Math.random() * alphabet.length)];
      const code = `${Array.from({ length: 4 }, pick).join('')}-${Array.from({ length: 4 }, pick).join('')}`;
      s.invites.push({ code, homeId, expiresOn: addDays(today(), 7) });
      return code;
    });
  }

  async updateMyReminders(homeId: string, patch: ReminderSettings) {
    await this.mutate((s) => {
      Object.assign(this.requireMember(s, homeId), patch);
    });
  }

  async loadHome(homeId: string): Promise<HomeSnapshot> {
    const s = await this.load();
    this.requireMember(s, homeId);
    const since = monthStart(addDays(monthStart(today()), -1));
    return {
      members: s.memberships
        .filter((m) => m.homeId === homeId && !m.leftAt)
        .map((m) => ({
          userId: m.userId,
          displayName: s.profiles[m.userId]?.displayName ?? 'Someone',
          role: m.role,
          notifyExpiry: m.notifyExpiry,
          notifyChores: m.notifyChores,
          notifyUpkeep: m.notifyUpkeep,
          notifyBills: m.notifyBills,
        })),
      locations: s.locations.filter((l) => l.homeId === homeId).map(({ id, name, kind }) => ({ id, name, kind })),
      items: s.items
        .filter((i) => i.homeId === homeId && this.canSee(i))
        .filter((i) => i.status === 'active' || (i.finishedOn ?? '') >= since)
        .map((i) => ({ ...i })),
      chores: s.chores.filter((c) => c.homeId === homeId).map((c) => ({ ...c })),
      completions: s.completions
        .filter((c) => c.homeId === homeId && c.completedOn >= since)
        .map(({ id, choreId, userId, points, completedOn, at }) => ({ id, choreId, userId, points, completedOn, at })),
      listItems: s.listItems.filter((l) => l.homeId === homeId && !l.removed).map(({ homeId: _h, removed: _r, ...l }) => l),
      upkeep: s.upkeep.filter((u) => u.homeId === homeId).map((u) => ({ ...u, history: readHistory(u.history, u.lastDone) })),
      bills: s.bills.filter((b) => b.homeId === homeId).map((b) => ({ ...b })),
      expenses: s.expenses.filter((e) => e.homeId === homeId && e.paidOn >= since).map(({ previousDue: _p, ...e }) => ({ ...e })),
      splitCosts: !!s.homes.find((h) => h.id === homeId)?.splitCosts,
      openSplits: s.expenses.filter((e) => e.homeId === homeId && e.splitWith && !e.settledBy).map(({ previousDue: _p, ...e }) => ({ ...e })),
      settlements: (s.settlements ?? []).filter((p) => p.homeId === homeId && (!p.settledBy || p.paidOn >= since)).map(({ homeId: _h, ...p }) => p),
      billsReady: true,
    };
  }

  /** Demo data only changes on this device, so there is nothing to watch. */
  watchHome(_homeId: string, _onChange: () => void) {
    return () => {};
  }

  async addListItem(homeId: string, name: string, quantity: string | null) {
    return this.mutate((s) => {
      this.requireMember(s, homeId);
      const clean = name.trim().slice(0, 80);
      if (!clean) throw new FriendlyError('Type what you need.');
      const id = newId('l');
      s.listItems.push({ id, homeId, name: clean, quantity: quantity?.trim() || null, checked: false, addedBy: ME, checkedBy: null });
      return id;
    });
  }

  async updateListItem(homeId: string, listItemId: string, name: string, quantity: string | null) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const line = s.listItems.find((l) => l.id === listItemId && l.homeId === homeId);
      if (!line) throw new FriendlyError('That item is gone from the list.');
      const clean = name.trim().slice(0, 80);
      if (!clean) throw new FriendlyError('Type what you need.');
      line.name = clean;
      line.quantity = quantity?.trim().slice(0, 30) || null;
    });
  }

  async setListItemChecked(homeId: string, listItemId: string, checked: boolean) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const line = s.listItems.find((l) => l.id === listItemId && l.homeId === homeId);
      if (!line) throw new FriendlyError('That item is gone from the list.');
      line.checked = checked;
      line.checkedBy = checked ? ME : null;
    });
  }

  async deleteListItem(homeId: string, listItemId: string) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.listItems = s.listItems.filter((l) => !(l.id === listItemId && l.homeId === homeId));
    });
  }

  async removeListItems(homeId: string, ids: string[]) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      for (const l of s.listItems) if (l.homeId === homeId && ids.includes(l.id)) l.removed = true;
    });
  }

  async restoreListItems(homeId: string, ids: string[]) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      for (const l of s.listItems) if (l.homeId === homeId && ids.includes(l.id)) l.removed = false;
    });
  }

  async addUpkeep(homeId: string, input: NewUpkeep) {
    return this.mutate((s) => {
      this.requireMember(s, homeId);
      const title = input.title.trim().slice(0, 80);
      if (!title) throw new FriendlyError('Give it a name.');
      const id = newId('u');
      s.upkeep.push({
        id,
        homeId,
        title,
        kind: input.kind,
        repeatEveryMonths: input.kind === 'task' ? input.repeatEveryMonths : null,
        repeatEveryDays: input.kind === 'task' ? (input.repeatEveryDays ?? null) : null,
        nextDue: input.nextDue,
        lastDone: null,
        notes: input.notes?.trim() || null,
        history: [],
      });
      return id;
    });
  }

  async updateUpkeep(homeId: string, upkeepId: string, input: NewUpkeep) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const job = s.upkeep.find((u) => u.id === upkeepId && u.homeId === homeId);
      if (!job) throw new FriendlyError('That job is gone.');
      const title = input.title.trim().slice(0, 80);
      if (!title) throw new FriendlyError('Give it a name.');
      job.title = title;
      job.kind = input.kind;
      job.repeatEveryMonths = input.kind === 'task' ? input.repeatEveryMonths : null;
      job.repeatEveryDays = input.kind === 'task' ? (input.repeatEveryDays ?? null) : null;
      job.nextDue = input.nextDue;
      job.notes = input.notes?.trim() || null;
    });
  }

  private async changeUpkeep(homeId: string, upkeepId: string, change: (job: Upkeep) => Partial<Upkeep>) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const job = s.upkeep.find((u) => u.id === upkeepId && u.homeId === homeId);
      if (!job) throw new FriendlyError('That job is gone.');
      Object.assign(job, change({ ...job, history: readHistory(job.history, job.lastDone) }));
    });
  }

  completeUpkeep(homeId: string, upkeepId: string, record: NewUpkeepRecord) {
    return this.changeUpkeep(homeId, upkeepId, (job) => recordDone(job, newId('r'), record, Date.now()));
  }

  updateUpkeepRecord(homeId: string, upkeepId: string, recordId: string, record: NewUpkeepRecord) {
    return this.changeUpkeep(homeId, upkeepId, (job) => changeRecord(job, recordId, record));
  }

  deleteUpkeepRecord(homeId: string, upkeepId: string, recordId: string) {
    return this.changeUpkeep(homeId, upkeepId, (job) => removeRecord(job, recordId));
  }

  async deleteUpkeep(homeId: string, upkeepId: string) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.upkeep = s.upkeep.filter((u) => !(u.id === upkeepId && u.homeId === homeId));
    });
  }

  async restoreUpkeep(homeId: string, upkeep: Upkeep) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const job = s.upkeep.find((u) => u.id === upkeep.id && u.homeId === homeId);
      if (job) Object.assign(job, { nextDue: upkeep.nextDue, lastDone: upkeep.lastDone, history: upkeep.history });
      else s.upkeep.push({ ...upkeep });
    });
  }

  private expenseDetails(input: NewExpense) {
    const title = input.title.trim().slice(0, 80);
    if (!title) throw new FriendlyError('Give it a name.');
    return { title, amountCents: input.amountCents, paidBy: input.paidBy, paidOn: input.paidOn };
  }

  private findBill(s: DemoState, homeId: string, billId: string) {
    this.requireMember(s, homeId);
    const bill = s.bills.find((b) => b.id === billId && b.homeId === homeId);
    if (!bill) throw new FriendlyError('That bill is gone.');
    return bill;
  }

  async addBill(homeId: string, input: NewBill) {
    return this.mutate((s) => {
      this.requireMember(s, homeId);
      const title = input.title.trim().slice(0, 80);
      if (!title) throw new FriendlyError('Give it a name.');
      const id = newId('b');
      s.bills.push({ id, homeId, ...input, title, dueDay: dueDayFor(input.nextDue) });
      return id;
    });
  }

  async updateBill(homeId: string, billId: string, input: NewBill) {
    await this.mutate((s) => {
      const bill = this.findBill(s, homeId, billId);
      const title = input.title.trim().slice(0, 80);
      if (!title) throw new FriendlyError('Give it a name.');
      Object.assign(bill, input, { title, dueDay: dueDayFor(input.nextDue, bill) });
    });
  }

  async deleteBill(homeId: string, billId: string) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.bills = s.bills.filter((b) => !(b.id === billId && b.homeId === homeId));
    });
  }

  async payBill(homeId: string, billId: string, payment: Omit<NewExpense, 'title'>, due?: DateOnly | null) {
    return this.mutate((s) => {
      const bill = this.findBill(s, homeId, billId);
      if (!bill.nextDue) throw new FriendlyError('That bill is already paid.');
      if (due && due !== bill.nextDue) throw new FriendlyError('Someone has just paid or changed this bill. Go back and check it.');
      const id = newId('e');
      s.expenses.push({ id, homeId, billId, ...this.expenseDetails({ ...payment, title: bill.title }), splitWith: payment.splitWith ?? null, settledBy: null, previousDue: bill.nextDue });
      bill.nextDue = nextBillDue(bill.nextDue, bill, bill.dueDay);
      return id;
    });
  }

  async addExpense(homeId: string, input: NewExpense) {
    return this.mutate((s) => {
      this.requireMember(s, homeId);
      const id = newId('e');
      s.expenses.push({ id, homeId, billId: null, ...this.expenseDetails(input), splitWith: input.splitWith ?? null, settledBy: null, previousDue: null });
      return id;
    });
  }

  async updateExpense(homeId: string, expenseId: string, input: NewExpense) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const expense = s.expenses.find((e) => e.id === expenseId && e.homeId === homeId);
      if (!expense) throw new FriendlyError('That expense is gone.');
      const details = this.expenseDetails(input);
      if (expense.settledBy && (expense.amountCents !== details.amountCents || expense.paidBy !== details.paidBy)) throw new FriendlyError(SETTLED);
      Object.assign(expense, details, input.splitWith === undefined || expense.settledBy ? null : { splitWith: input.splitWith, settledBy: null });
    });
  }

  async settleUp(homeId: string, payback: NewSettlement) {
    return this.mutate((s) => {
      this.requireMember(s, homeId);
      const all = (s.settlements ??= []);
      const split = s.expenses.filter((e) => e.homeId === homeId && e.splitWith && !e.settledBy);
      const paid = all.filter((p) => p.homeId === homeId && !p.settledBy);
      if (!canPayBack(balances(split, paid), payback)) throw new FriendlyError(NOT_OWED);
      const one = { id: newId('s'), homeId, ...payback, settledBy: null as string | null };
      all.push(one);
      if (balances(split, [...paid, one]).size === 0) for (const x of [...split, ...paid, one]) x.settledBy = one.id;
      return one.id;
    });
  }

  async undoSettleUp(homeId: string, settlementId: string) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.settlements = (s.settlements ?? []).filter((p) => p.id !== settlementId);
      for (const x of [...s.expenses, ...s.settlements]) if (x.settledBy === settlementId) x.settledBy = null;
    });
  }

  async deleteExpense(homeId: string, expenseId: string) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const expense = s.expenses.find((e) => e.id === expenseId && e.homeId === homeId);
      if (!expense) return;
      const bill = s.bills.find((b) => b.id === expense.billId);
      // Only the latest payment: the bill still sits where that payment moved it.
      if (bill && expense.previousDue && bill.nextDue === nextBillDue(expense.previousDue, bill, bill.dueDay)) {
        bill.nextDue = expense.previousDue;
      }
      s.expenses = s.expenses.filter((e) => e !== expense);
    });
  }

  async addItem(homeId: string, input: NewItem) {
    return (await this.putAway(homeId, [input], []))[0];
  }

  async putAway(homeId: string, items: NewItem[], listItemIds: string[]) {
    return this.mutate((s) => {
      this.requireMember(s, homeId);
      const lines = s.listItems.filter((l) => l.homeId === homeId && listItemIds.includes(l.id));
      if (lines.length < listItemIds.length || lines.some((l) => l.removed)) throw new FriendlyError(LIST_CHANGED);
      for (const l of lines) l.removed = true;
      return items.map((input) => {
        const id = newId('i');
        s.items.push({
          id,
          homeId,
          locationId: input.locationId,
          name: input.name.trim(),
          quantity: input.quantity?.trim() || null,
          expiryDate: input.expiryDate,
          openedOn: input.openedOn,
          daysGoodAfterOpening: input.daysGoodAfterOpening,
          visibility: input.private ? 'private' : 'shared',
          ownerId: input.private ? ME : null,
          status: 'active',
          finishedOn: null,
          finishedBy: null,
        });
        return id;
      });
    });
  }

  async undoPutAway(homeId: string, itemIds: string[], listItemIds: string[]) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.items = s.items.filter((i) => i.homeId !== homeId || !itemIds.includes(i.id));
      for (const l of s.listItems) if (l.homeId === homeId && listItemIds.includes(l.id)) l.removed = false;
    });
  }

  private findVisibleItem(s: DemoState, itemId: string) {
    const item = s.items.find((i) => i.id === itemId);
    if (!item || !this.canSee(item)) throw new FriendlyError('That item is gone.');
    this.requireMember(s, item.homeId);
    return item;
  }

  async updateItem(_homeId: string, itemId: string, input: ItemEdit) {
    await this.mutate((s) => {
      const item = this.findVisibleItem(s, itemId);
      if (item.status !== 'active') throw new FriendlyError('That item is gone.');
      const name = input.name.trim().slice(0, 80);
      if (!name) throw new FriendlyError('Give it a name.');
      item.name = name;
      if (input.quantity !== undefined) item.quantity = input.quantity?.trim() || null;
      item.locationId = input.locationId;
      item.expiryDate = input.expiryDate;
      item.openedOn = input.openedOn;
      item.daysGoodAfterOpening = input.daysGoodAfterOpening;
    });
  }

  async finishItem(_homeId: string, itemId: string, how: Exclude<ItemStatus, 'active'>) {
    await this.mutate((s) => {
      const item = this.findVisibleItem(s, itemId);
      item.status = how;
      item.finishedOn = today();
      item.finishedBy = ME;
    });
  }

  async deleteItem(_homeId: string, itemId: string) {
    await this.mutate((s) => {
      const item = this.findVisibleItem(s, itemId);
      s.items = s.items.filter((i) => i !== item);
    });
  }

  async restoreItem(homeId: string, item: Item) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.items = s.items.filter((i) => i.id !== item.id);
      s.items.push({ ...item, status: 'active', finishedOn: null, finishedBy: null });
    });
  }

  async addChore(homeId: string, input: NewChore) {
    return this.mutate((s) => {
      this.requireMember(s, homeId);
      const id = newId('c');
      s.chores.push({ id, homeId, ...input, title: input.title.trim(), nextDue: input.nextDue ?? today() });
      return id;
    });
  }

  async updateChore(homeId: string, choreId: string, input: ChoreEdit) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const chore = s.chores.find((c) => c.id === choreId && c.homeId === homeId);
      if (!chore) throw new FriendlyError('That chore is gone.');
      const title = input.title.trim().slice(0, 80);
      if (!title) throw new FriendlyError('Give it a name.');
      chore.title = title;
      chore.assigneeId = input.assigneeId;
      chore.points = input.points;
      chore.repeatEveryDays = input.repeatEveryDays;
      chore.nextDue = input.nextDue;
    });
  }

  async deleteChore(homeId: string, choreId: string) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.chores = s.chores.filter((c) => !(c.id === choreId && c.homeId === homeId));
    });
  }

  async completeChore(_homeId: string, choreId: string) {
    return this.mutate((s) => {
      const chore = s.chores.find((c) => c.id === choreId);
      if (!chore) throw new FriendlyError('That chore is gone.');
      this.requireMember(s, chore.homeId);
      const id = newId('cc');
      s.completions.push({
        id,
        homeId: chore.homeId,
        choreId,
        userId: ME,
        points: chore.points,
        completedOn: today(),
        previousDue: chore.nextDue,
      });
      chore.nextDue = chore.repeatEveryDays ? addDays(today(), chore.repeatEveryDays) : null;
      return id;
    });
  }

  async uncompleteChore(_homeId: string, completionId: string) {
    await this.mutate((s) => {
      const done = s.completions.find((c) => c.id === completionId && c.userId === ME);
      if (!done) throw new FriendlyError('You can only undo your own chores.');
      const chore = s.chores.find((c) => c.id === done.choreId);
      if (chore) chore.nextDue = done.previousDue;
      s.completions = s.completions.filter((c) => c !== done);
    });
  }
}
