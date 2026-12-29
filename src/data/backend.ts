import type { DateOnly } from '../lib/dates';
import type {
  ChoreEdit,
  HomeSnapshot,
  HomeSummary,
  Item,
  ItemStatus,
  ItemEdit,
  NewBill,
  NewChore,
  NewExpense,
  NewSettlement,
  NewItem,
  NewUpkeep,
  NewUpkeepRecord,
  Profile,
  ReminderSettings,
  Upkeep,
} from './types';

/** How people sign in. Each backend offers one of these. */
export type SignInMethods =
  | { kind: 'demo'; start(): Promise<void> }
  | {
      kind: 'password';
      signIn(email: string, password: string): Promise<void>;
      createAccount(name: string, email: string, password: string): Promise<void>;
      sendPasswordReset(email: string): Promise<void>;
    };

/** Notifications aren't allowed on this device; steps say how to allow them. */
export class NotAllowedError extends Error {
  steps: string[];
  constructor(message: string, steps: string[]) {
    super(message);
    this.steps = steps;
  }
}

export type LedgerStatus = 'connected' | 'broken' | 'off';

/** Other apps linked to this person's account, where the backend supports them. */
export interface ConnectedApps {
  /** 'broken' means the code has stopped working and a new one is needed. */
  ledgerStatus(): Promise<LedgerStatus>;
  connectLedger(code: string): Promise<void>;
  disconnectLedger(): Promise<void>;
  /** Tells the server a home's expenses changed, so it can update people's ledgers. Doesn't wait. */
  expensesChanged(homeId: string): void;
}

/** Push notifications on this device, where the backend and device support them. */
export interface DeviceNotifications {
  /** Whether this device can get notifications from nook at all, and if not, why. */
  availability(): Promise<{ ok: true } | { ok: false; reason: string; steps?: string[] }>;
  /** Whether this device already lets nook show notifications. */
  isAllowed(): Promise<boolean>;
  /** Calls back when that changes, where the browser says so. Returns an unsubscribe function. */
  onAllowedChange(callback: () => void): () => void;
  /** Whether this device is currently signed up for notifications. */
  isEnabled(): Promise<boolean>;
  /** Asks permission if needed, then signs this device up. */
  enable(): Promise<void>;
  disable(): Promise<void>;
  /**
   * Sends a notification to this person's devices right away, then waits a
   * little to see what this device does with it.
   */
  sendTest(): Promise<'shown' | 'notShown' | 'notArrived'>;
}

/**
 * Everything the app asks of its data source. The demo backend keeps data on
 * the device with sample content; Firebase is the real thing.
 */
export interface Backend {
  readonly mode: 'demo' | 'firebase';
  readonly signIn: SignInMethods;
  readonly notifications: DeviceNotifications | null;
  readonly connections: ConnectedApps | null;

  currentUserId(): Promise<string | null>;
  onAuthChange(listener: () => void): () => void;
  signOut(): Promise<void>;

  getProfile(): Promise<Profile>;
  updateProfile(patch: Partial<Omit<Profile, 'id'>>): Promise<void>;

  listHomes(): Promise<HomeSummary[]>;
  createHome(name: string): Promise<string>;
  joinHome(code: string): Promise<string>;
  leaveHome(homeId: string): Promise<void>;
  renameHome(homeId: string, name: string): Promise<void>;
  /** Turns keeping track of who owes whom on or off, for everyone. Owners only. */
  setSplitCosts(homeId: string, on: boolean): Promise<void>;
  createInvite(homeId: string): Promise<string>;
  updateMyReminders(homeId: string, patch: ReminderSettings): Promise<void>;

  loadHome(homeId: string): Promise<HomeSnapshot>;
  /** Returns the new item's id. */
  addItem(homeId: string, item: NewItem): Promise<string>;
  updateItem(homeId: string, itemId: string, item: ItemEdit): Promise<void>;
  finishItem(homeId: string, itemId: string, how: Exclude<ItemStatus, 'active'>): Promise<void>;
  /** Gone for good. finishItem with 'deleted' keeps it in Recently removed. */
  deleteItem(homeId: string, itemId: string): Promise<void>;
  /** Puts back an item that was used up, binned or deleted, as it was. */
  restoreItem(homeId: string, item: Item): Promise<void>;
  /** Returns the new chore's id. */
  addChore(homeId: string, chore: NewChore): Promise<string>;
  updateChore(homeId: string, choreId: string, chore: ChoreEdit): Promise<void>;
  deleteChore(homeId: string, choreId: string): Promise<void>;
  /** Returns the completion's id, for uncompleteChore. */
  completeChore(homeId: string, choreId: string): Promise<string>;
  uncompleteChore(homeId: string, completionId: string): Promise<void>;

  /** Returns the new line's id. */
  addListItem(homeId: string, name: string, quantity: string | null): Promise<string>;
  updateListItem(homeId: string, listItemId: string, name: string, quantity: string | null): Promise<void>;
  setListItemChecked(homeId: string, listItemId: string, checked: boolean): Promise<void>;
  deleteListItem(homeId: string, listItemId: string): Promise<void>;
  /** Takes lines off the list. They can be put back, just as they were, for a day. */
  removeListItems(homeId: string, listItemIds: string[]): Promise<void>;
  restoreListItems(homeId: string, listItemIds: string[]): Promise<void>;
  /** Adds these to Stock and takes their lines off the list, all or nothing. Returns the new items' ids. */
  putAway(homeId: string, items: NewItem[], listItemIds: string[]): Promise<string[]>;
  undoPutAway(homeId: string, itemIds: string[], listItemIds: string[]): Promise<void>;

  /** Returns the new job's id. */
  addUpkeep(homeId: string, upkeep: NewUpkeep): Promise<string>;
  updateUpkeep(homeId: string, upkeepId: string, upkeep: NewUpkeep): Promise<void>;
  /** Marks a task done today and moves it to its next date. */
  completeUpkeep(homeId: string, upkeepId: string, record: NewUpkeepRecord): Promise<void>;
  updateUpkeepRecord(homeId: string, upkeepId: string, recordId: string, record: NewUpkeepRecord): Promise<void>;
  deleteUpkeepRecord(homeId: string, upkeepId: string, recordId: string): Promise<void>;
  deleteUpkeep(homeId: string, upkeepId: string): Promise<void>;
  /** Puts a job or warranty back as it was, after it was marked done or removed. */
  restoreUpkeep(homeId: string, upkeep: Upkeep): Promise<void>;

  /** Returns the new bill's id. */
  addBill(homeId: string, bill: NewBill): Promise<string>;
  updateBill(homeId: string, billId: string, bill: NewBill): Promise<void>;
  /** Payments already recorded stay. */
  deleteBill(homeId: string, billId: string): Promise<void>;
  /** Records the payment and moves the bill to its next date. Returns the expense's id. */
  /** `due` is the date being paid for: if someone has just paid it, it isn't paid twice. */
  payBill(homeId: string, billId: string, payment: Omit<NewExpense, 'title'>, due?: DateOnly | null): Promise<string>;
  /** Returns the new expense's id. */
  addExpense(homeId: string, expense: NewExpense): Promise<string>;
  updateExpense(homeId: string, expenseId: string, expense: NewExpense): Promise<void>;
  /** Deleting a bill's latest payment makes the bill due again. */
  deleteExpense(homeId: string, expenseId: string): Promise<void>;
  /** Records money paid back. If that makes everyone square, everything up to then is settled. Returns its id. */
  settleUp(homeId: string, payback: NewSettlement): Promise<string>;
  /** Takes a payback out again, and whatever it settled counts once more. */
  undoSettleUp(homeId: string, settlementId: string): Promise<void>;

  /** Calls onChange when anything in the home changes, including on other devices. Returns an unsubscribe function. */
  watchHome(homeId: string, onChange: () => void): () => void;
}

/** Errors meant to be shown to the person as they are. */
export class FriendlyError extends Error {}

export const SETTLED = 'This has been settled up. Remove the payback first, under Who owes whom.';
export const NOT_OWED = 'That’s more than is owed now. Someone may have just recorded it, so go back and check.';
export const LIST_CHANGED = 'Someone has just changed the shopping list. Go back and check it.';
