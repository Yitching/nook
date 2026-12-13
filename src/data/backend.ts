import type {
  HomeSnapshot,
  HomeSummary,
  NewChore,
  NewItem,
  Profile,
  ReminderSettings,
} from './types';

/** How people sign in. Each backend offers one of these. */
export type SignInMethods =
  | { kind: 'demo'; start(): Promise<void> }
  | { kind: 'email-code'; sendCode(email: string): Promise<void>; verifyCode(email: string, code: string): Promise<void> }
  | {
      kind: 'password';
      signIn(email: string, password: string): Promise<void>;
      createAccount(name: string, email: string, password: string): Promise<void>;
      sendPasswordReset(email: string): Promise<void>;
    };

/**
 * Everything the app asks of its data source. The demo backend keeps data on
 * the device with sample content; Firebase and Supabase are the real thing.
 */
export interface Backend {
  readonly mode: 'demo' | 'supabase' | 'firebase';
  readonly signIn: SignInMethods;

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
  createInvite(homeId: string): Promise<string>;
  updateMyReminders(homeId: string, patch: ReminderSettings): Promise<void>;

  loadHome(homeId: string): Promise<HomeSnapshot>;
  addItem(homeId: string, item: NewItem): Promise<void>;
  finishItem(homeId: string, itemId: string, how: 'used' | 'binned'): Promise<void>;
  deleteItem(homeId: string, itemId: string): Promise<void>;
  addChore(homeId: string, chore: NewChore): Promise<void>;
  completeChore(homeId: string, choreId: string): Promise<void>;
  uncompleteChore(homeId: string, completionId: string): Promise<void>;
}

/** Errors meant to be shown to the person as they are. */
export class FriendlyError extends Error {}
