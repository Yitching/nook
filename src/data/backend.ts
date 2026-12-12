import type {
  HomeSnapshot,
  HomeSummary,
  NewChore,
  NewItem,
  Profile,
  ReminderSettings,
} from './types';

/**
 * Everything the app asks of its data source. The demo backend keeps data on
 * the device with sample content; the Supabase backend is the real thing.
 */
export interface Backend {
  readonly mode: 'demo' | 'supabase';

  currentUserId(): Promise<string | null>;
  onAuthChange(listener: () => void): () => void;
  sendSignInCode(email: string): Promise<void>;
  verifySignInCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;

  getProfile(): Promise<Profile>;
  updateProfile(patch: Partial<Omit<Profile, 'id'>>): Promise<void>;

  listHomes(): Promise<HomeSummary[]>;
  createHome(name: string): Promise<string>;
  joinHome(code: string): Promise<string>;
  leaveHome(homeId: string): Promise<void>;
  renameHome(homeId: string, name: string): Promise<void>;
  createInvite(homeId: string): Promise<string>;
  updateMyReminders(homeId: string, patch: ReminderSettings): Promise<void>;

  loadHome(homeId: string): Promise<HomeSnapshot>;
  addItem(homeId: string, item: NewItem): Promise<void>;
  finishItem(itemId: string, how: 'used' | 'binned'): Promise<void>;
  deleteItem(itemId: string): Promise<void>;
  addChore(homeId: string, chore: NewChore): Promise<void>;
  completeChore(choreId: string): Promise<void>;
  uncompleteChore(completionId: string): Promise<void>;
}

/** Errors meant to be shown to the person as they are. */
export class FriendlyError extends Error {}
