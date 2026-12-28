import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays, addMonths, today, type DateOnly } from '../lib/dates';
import { nextUpkeepDue } from '../lib/upkeep';
import { monthStart } from '../lib/progress';
import { FriendlyError, type Backend, type DeviceNotifications, type SignInMethods } from './backend';
import type {
  Chore,
  ChoreCompletion,
  HomeSnapshot,
  HomeSummary,
  Item,
  ChoreEdit,
  ItemEdit,
  ListItem,
  Location,
  NewChore,
  NewItem,
  NewUpkeep,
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
const STORAGE_KEY = 'nook-demo-v2';
const ME = 'u-you';

type MembershipRow = {
  homeId: string;
  userId: string;
  role: Role;
  leftAt: string | null;
  notifyExpiry: boolean;
  notifyChores: boolean;
  notifyUpkeep: boolean;
};

type DemoState = {
  signedIn: boolean;
  profiles: Record<string, Profile>;
  homes: { id: string; name: string }[];
  memberships: MembershipRow[];
  invites: { code: string; homeId: string; expiresOn: DateOnly }[];
  locations: (Location & { homeId: string })[];
  items: Item[];
  chores: Chore[];
  completions: (ChoreCompletion & { homeId: string; previousDue: DateOnly | null })[];
  listItems: (ListItem & { homeId: string })[];
  upkeep: Upkeep[];
};

let counter = 0;
const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function membership(homeId: string, userId: string, role: Role): MembershipRow {
  return { homeId, userId, role, leftAt: null, notifyExpiry: true, notifyChores: true, notifyUpkeep: true };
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
    item(family, 'fridge', name, {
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

  const done = (choreId: string, userId: string, points: number, daysAgo: number) => ({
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
    notes: null,
    ...extra,
  });

  return {
    signedIn: true,
    profiles: {
      [ME]: { id: ME, displayName: 'You', theme: 'minimal', funExtras: null },
      'u-mum': { id: 'u-mum', displayName: 'Mum', theme: 'minimal', funExtras: null },
      'u-dad': { id: 'u-dad', displayName: 'Dad', theme: 'minimal', funExtras: null },
      'u-alvin': { id: 'u-alvin', displayName: 'Alvin', theme: 'soda', funExtras: null },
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
      line(family, 'Eggs', 'u-mum', '10'),
      line(family, 'Bread', 'u-dad'),
      line(family, 'Bananas', ME, '1 bunch'),
      { ...line(family, 'Dish soap', 'u-mum'), checked: true, checkedBy: 'u-dad' },
      line(alvin, 'Coffee beans', 'u-alvin'),
    ],
    upkeep: [
      job(family, 'Service the aircon', { repeatEveryMonths: 3, nextDue: addDays(t, 5), lastDone: addMonths(addDays(t, 5), -3) }),
      job(family, 'Change the water filter', { repeatEveryMonths: 6, nextDue: addDays(t, 40) }),
      job(family, 'Fridge warranty', { kind: 'warranty', nextDue: addDays(t, 21), notes: 'Receipt is in the kitchen drawer.' }),
      job(alvin, 'Washing machine warranty', { kind: 'warranty', nextDue: addMonths(t, 20) }),
    ],
  };
}

export class DemoBackend implements Backend {
  readonly mode = 'demo' as const;
  readonly notifications: DeviceNotifications | null = null;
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
    const thisMonth = monthStart(today());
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
        })),
      locations: s.locations.filter((l) => l.homeId === homeId).map(({ id, name, kind }) => ({ id, name, kind })),
      items: s.items
        .filter((i) => i.homeId === homeId && this.canSee(i))
        .filter((i) => i.status === 'active' || (i.finishedOn ?? '') >= thisMonth)
        .map((i) => ({ ...i })),
      chores: s.chores.filter((c) => c.homeId === homeId).map((c) => ({ ...c })),
      completions: s.completions
        .filter((c) => c.homeId === homeId && c.completedOn >= since)
        .map(({ id, choreId, userId, points, completedOn }) => ({ id, choreId, userId, points, completedOn })),
      listItems: s.listItems.filter((l) => l.homeId === homeId).map(({ homeId: _h, ...l }) => l),
      upkeep: s.upkeep.filter((u) => u.homeId === homeId).map((u) => ({ ...u })),
    };
  }

  /** Demo data only changes on this device, so there is nothing to watch. */
  watchHome(_homeId: string, _onChange: () => void) {
    return () => {};
  }

  async addListItem(homeId: string, name: string, quantity: string | null) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const clean = name.trim().slice(0, 80);
      if (!clean) throw new FriendlyError('Type what you need.');
      s.listItems.push({ id: newId('l'), homeId, name: clean, quantity: quantity?.trim() || null, checked: false, addedBy: ME, checkedBy: null });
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

  async clearCheckedListItems(homeId: string) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.listItems = s.listItems.filter((l) => !(l.homeId === homeId && l.checked));
    });
  }

  async addUpkeep(homeId: string, input: NewUpkeep) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const title = input.title.trim().slice(0, 80);
      if (!title) throw new FriendlyError('Give it a name.');
      s.upkeep.push({
        id: newId('u'),
        homeId,
        title,
        kind: input.kind,
        repeatEveryMonths: input.kind === 'task' ? input.repeatEveryMonths : null,
        nextDue: input.nextDue,
        lastDone: null,
        notes: input.notes?.trim() || null,
      });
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
      job.nextDue = input.nextDue;
      job.notes = input.notes?.trim() || null;
    });
  }

  async completeUpkeep(homeId: string, upkeepId: string) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      const job = s.upkeep.find((u) => u.id === upkeepId && u.homeId === homeId);
      if (!job) throw new FriendlyError('That job is gone.');
      job.lastDone = today();
      job.nextDue = nextUpkeepDue(job.repeatEveryMonths, job.lastDone);
    });
  }

  async deleteUpkeep(homeId: string, upkeepId: string) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.upkeep = s.upkeep.filter((u) => !(u.id === upkeepId && u.homeId === homeId));
    });
  }

  async addItem(homeId: string, input: NewItem) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.items.push({
        id: newId('i'),
        homeId,
        locationId: input.locationId,
        name: input.name.trim(),
        expiryDate: input.expiryDate,
        openedOn: input.openedOn,
        daysGoodAfterOpening: input.daysGoodAfterOpening,
        visibility: input.private ? 'private' : 'shared',
        ownerId: input.private ? ME : null,
        status: 'active',
        finishedOn: null,
        finishedBy: null,
      });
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
      item.locationId = input.locationId;
      item.expiryDate = input.expiryDate;
      item.openedOn = input.openedOn;
      item.daysGoodAfterOpening = input.daysGoodAfterOpening;
    });
  }

  async finishItem(_homeId: string, itemId: string, how: 'used' | 'binned') {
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

  async addChore(homeId: string, input: NewChore) {
    await this.mutate((s) => {
      this.requireMember(s, homeId);
      s.chores.push({ id: newId('c'), homeId, ...input, title: input.title.trim(), nextDue: today() });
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
    await this.mutate((s) => {
      const chore = s.chores.find((c) => c.id === choreId);
      if (!chore) throw new FriendlyError('That chore is gone.');
      this.requireMember(s, chore.homeId);
      s.completions.push({
        id: newId('cc'),
        homeId: chore.homeId,
        choreId,
        userId: ME,
        points: chore.points,
        completedOn: today(),
        previousDue: chore.nextDue,
      });
      chore.nextDue = chore.repeatEveryDays ? addDays(today(), chore.repeatEveryDays) : null;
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
