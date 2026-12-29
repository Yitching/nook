import type { DateOnly } from '../lib/dates';
import type { FontKey } from '../theme/fonts';
import type { TextSize } from '../theme/textSize';
import type { ThemeKey } from '../theme/tokens';

export type Role = 'owner' | 'member';

export type Profile = {
  id: string;
  displayName: string;
  theme: ThemeKey;
  /** null = follow the theme's default. */
  funExtras: boolean | null;
  /** null = the theme's own lettering. */
  font: FontKey | null;
  /** null = the normal size. */
  textSize: TextSize | null;
};

export type HomeSummary = {
  id: string;
  name: string;
  myRole: Role;
  memberNames: string[];
};

export type Member = {
  userId: string;
  displayName: string;
  role: Role;
  notifyExpiry: boolean;
  notifyChores: boolean;
  notifyUpkeep: boolean;
  notifyBills: boolean;
};

export type LocationKind = 'fridge' | 'freezer' | 'pantry' | 'bathroom' | 'other';

export type Location = {
  id: string;
  name: string;
  kind: LocationKind;
};

export type ItemStatus = 'active' | 'used' | 'binned' | 'deleted';

export type Item = {
  id: string;
  homeId: string;
  locationId: string | null;
  name: string;
  /** As typed, like on the shopping list: "2 packs". */
  quantity: string | null;
  expiryDate: DateOnly | null;
  openedOn: DateOnly | null;
  daysGoodAfterOpening: number | null;
  visibility: 'shared' | 'private';
  ownerId: string | null;
  status: ItemStatus;
  finishedOn: DateOnly | null;
  finishedBy: string | null;
  /** When it was added and by whom, and when it was finished, in milliseconds. */
  at?: number;
  addedBy?: string;
  finishedAt?: number;
};

export type Chore = {
  id: string;
  homeId: string;
  title: string;
  assigneeId: string | null;
  points: number;
  repeatEveryDays: number | null;
  /** null = a one-off chore that's done. */
  nextDue: DateOnly | null;
};

export type ChoreCompletion = {
  id: string;
  choreId: string;
  userId: string;
  points: number;
  completedOn: DateOnly;
  /** When it was ticked off, in milliseconds. */
  at?: number;
};

/** One line on the home's shopping list. */
export type ListItem = {
  id: string;
  name: string;
  quantity: string | null;
  checked: boolean;
  addedBy: string;
  checkedBy: string | null;
  /** When it was added, and ticked off, in milliseconds. */
  at?: number;
  checkedAt?: number;
};

/** A repeating job (service the aircon) or a warranty with an end date. */
export type UpkeepKind = 'task' | 'warranty';

export type Upkeep = {
  id: string;
  homeId: string;
  title: string;
  kind: UpkeepKind;
  /** Tasks only: null = a one-off. */
  repeatEveryMonths: number | null;
  /** Instead of months, for anything that comes round in days or weeks. */
  repeatEveryDays?: number | null;
  /** When a task is next due, or when a warranty ends. null = a one-off task that's done. */
  nextDue: DateOnly | null;
  lastDone: DateOnly | null;
  notes: string | null;
  /** Each time it was done, newest first. */
  history: UpkeepRecord[];
};

export type UpkeepRecord = {
  id: string;
  doneOn: DateOnly;
  by: string | null;
  costCents: number | null;
  note: string | null;
  /** Its cost isn't counted in Spending, say because it's there as an expense too. */
  leaveOut?: boolean;
  /** When it was recorded, in milliseconds. */
  at?: number;
};

export type NewUpkeepRecord = Omit<UpkeepRecord, 'id' | 'at'>;

/** Something the home pays, usually every month. */
export type Bill = {
  id: string;
  homeId: string;
  title: string;
  /** null = it varies, so it's asked for when paying. */
  amountCents: number | null;
  /** Who usually pays it, and gets its reminders. null = anyone. */
  payerId: string | null;
  /** null = a one-off. */
  repeatEveryMonths: number | null;
  /** Instead of months, for anything that comes round in days or weeks. */
  repeatEveryDays?: number | null;
  /** null = a one-off that's paid. */
  nextDue: DateOnly | null;
  /** The day of the month it aims for: a bill due on the 31st is due on the 28th in February. */
  dueDay: number;
};

/** Money spent for the home: a bill that was paid, or anything else. */
export type Expense = {
  id: string;
  homeId: string;
  billId: string | null;
  title: string;
  amountCents: number;
  paidBy: string;
  paidOn: DateOnly;
  /** Whose cost it is, in equal shares. null = not split. */
  splitWith: string[] | null;
  /** The payback that made everyone square again, after which it no longer counts. */
  settledBy: string | null;
  /** When it was recorded, in milliseconds, and by whom. */
  at?: number;
  addedBy?: string;
};

/** Money one person paid back to another. */
export type Settlement = {
  id: string;
  from: string;
  to: string;
  amountCents: number;
  paidOn: DateOnly;
  /** The payback that made everyone square: often this one. */
  settledBy: string | null;
  /** When it was recorded, in milliseconds, and by whom. */
  at?: number;
  addedBy?: string;
};

export type NewSettlement = Omit<Settlement, 'id' | 'settledBy' | 'at' | 'addedBy'>;

/** Everything the screens need about one home. */
export type HomeSnapshot = {
  members: Member[];
  locations: Location[];
  /** Active items, plus those that left Stock since the start of last month. */
  items: Item[];
  chores: Chore[];
  /** Completions since the start of last month. */
  completions: ChoreCompletion[];
  listItems: ListItem[];
  upkeep: Upkeep[];
  bills: Bill[];
  /** Since the start of last month. */
  expenses: Expense[];
  /** Whether this home keeps track of who owes whom. Owners choose. */
  splitCosts: boolean;
  /** Split and not yet settled, however old. */
  openSplits: Expense[];
  /** Paybacks that still count, and any since the start of last month. */
  settlements: Settlement[];
  /** False when the database's rules are older than bills, so they can't be read yet. */
  billsReady: boolean;
};

export type NewItem = {
  name: string;
  quantity?: string | null;
  locationId: string | null;
  expiryDate: DateOnly | null;
  openedOn: DateOnly | null;
  daysGoodAfterOpening: number | null;
  private: boolean;
};

export type NewChore = {
  title: string;
  assigneeId: string | null;
  points: number;
  repeatEveryDays: number | null;
  /** When it's first due. Left out means today. */
  nextDue?: DateOnly | null;
};

/** An edited chore: everything you can set when adding one, plus when it's next due. */
export type ChoreEdit = NewChore & { nextDue: DateOnly | null };

/** An edited item. Who can see it is fixed once it's added. */
export type ItemEdit = Omit<NewItem, 'private'>;

export type NewUpkeep = {
  title: string;
  kind: UpkeepKind;
  repeatEveryMonths: number | null;
  /** Instead of months, for anything that comes round in days or weeks. */
  repeatEveryDays?: number | null;
  nextDue: DateOnly | null;
  notes: string | null;
};

export type NewBill = {
  title: string;
  amountCents: number | null;
  payerId: string | null;
  repeatEveryMonths: number | null;
  /** Instead of months, for anything that comes round in days or weeks. */
  repeatEveryDays?: number | null;
  nextDue: DateOnly | null;
};

export type NewExpense = {
  title: string;
  amountCents: number;
  paidBy: string;
  paidOn: DateOnly;
  /** Left out: stays as it is. null: not split. */
  splitWith?: string[] | null;
};

export type ReminderSettings = Partial<Pick<Member, 'notifyExpiry' | 'notifyChores' | 'notifyUpkeep' | 'notifyBills'>>;
