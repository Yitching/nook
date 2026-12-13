import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { addDays, toDateOnly, today } from '../lib/dates';
import { monthStart } from '../lib/progress';
import { isThemeKey } from '../theme/tokens';
import { FriendlyError, type Backend, type SignInMethods } from './backend';
import type {
  Chore,
  ChoreCompletion,
  HomeSnapshot,
  HomeSummary,
  Item,
  Location,
  Member,
  NewChore,
  NewItem,
  Profile,
  ReminderSettings,
  Role,
} from './types';

type Row = Record<string, any>;

/** Messages raised by our database functions (SQLSTATE P0001) are written for people. */
function check<T>(result: { data: T; error: PostgrestError | null }): T {
  if (result.error) {
    if (result.error.code === 'P0001') throw new FriendlyError(result.error.message);
    throw new Error(result.error.message);
  }
  return result.data;
}

const toItem = (r: Row): Item => ({
  id: r.id,
  homeId: r.home_id,
  locationId: r.location_id,
  name: r.name,
  expiryDate: r.expiry_date,
  openedOn: r.opened_on,
  daysGoodAfterOpening: r.days_good_after_opening,
  visibility: r.visibility,
  ownerId: r.owner_id,
  status: r.status,
  finishedOn: r.finished_at ? toDateOnly(new Date(r.finished_at)) : null,
  finishedBy: r.finished_by,
});

const toChore = (r: Row): Chore => ({
  id: r.id,
  homeId: r.home_id,
  title: r.title,
  assigneeId: r.assignee_id,
  points: r.points,
  repeatEveryDays: r.repeat_every_days,
  nextDue: r.next_due,
});

export class SupabaseBackend implements Backend {
  readonly mode = 'supabase' as const;
  private client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    });
  }

  private async me(): Promise<string> {
    const id = await this.currentUserId();
    if (!id) throw new FriendlyError('Please sign in again.');
    return id;
  }

  async currentUserId() {
    const { data } = await this.client.auth.getSession();
    return data.session?.user.id ?? null;
  }

  onAuthChange(listener: () => void) {
    const { data } = this.client.auth.onAuthStateChange(() => listener());
    return () => data.subscription.unsubscribe();
  }

  readonly signIn: SignInMethods = {
    kind: 'email-code',
    sendCode: async (email) => {
      const { error } = await this.client.auth.signInWithOtp({ email: email.trim() });
      if (error) throw new FriendlyError(error.message);
    },
    verifyCode: async (email, code) => {
      const { error } = await this.client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
      if (error) throw new FriendlyError(error.message);
    },
  };

  async signOut() {
    await this.client.auth.signOut();
  }

  async getProfile(): Promise<Profile> {
    const id = await this.me();
    const r = check(await this.client.from('profiles').select('*').eq('id', id).single()) as Row;
    return {
      id: r.id,
      displayName: r.display_name,
      theme: isThemeKey(r.theme) ? r.theme : 'minimal',
      funExtras: r.fun_extras,
    };
  }

  async updateProfile(patch: Partial<Omit<Profile, 'id'>>) {
    const id = await this.me();
    const row: Row = {};
    if (patch.displayName !== undefined) row.display_name = patch.displayName;
    if (patch.theme !== undefined) row.theme = patch.theme;
    if (patch.funExtras !== undefined) row.fun_extras = patch.funExtras;
    check(await this.client.from('profiles').update(row).eq('id', id));
  }

  private async names(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = check(await this.client.from('profiles').select('id, display_name').in('id', ids)) as Row[];
    return new Map(rows.map((r) => [r.id, r.display_name || 'Someone']));
  }

  async listHomes(): Promise<HomeSummary[]> {
    const me = await this.me();
    const mine = check(
      await this.client.from('memberships').select('role, homes(id, name)').eq('user_id', me).is('left_at', null),
    ) as Row[];
    const homeIds = mine.map((m) => m.homes.id);
    if (homeIds.length === 0) return [];
    const everyone = check(
      await this.client.from('memberships').select('home_id, user_id').in('home_id', homeIds).is('left_at', null),
    ) as Row[];
    const names = await this.names([...new Set(everyone.map((m) => m.user_id as string))]);
    return mine
      .map((m) => ({
        id: m.homes.id as string,
        name: m.homes.name as string,
        myRole: m.role as Role,
        memberNames: everyone
          .filter((o) => o.home_id === m.homes.id)
          .map((o) => (o.user_id === me ? 'You' : names.get(o.user_id) ?? 'Someone')),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async createHome(name: string) {
    const home = check(await this.client.rpc('create_home', { p_name: name.trim() })) as Row;
    return home.id as string;
  }

  async joinHome(code: string) {
    return check(await this.client.rpc('join_home', { p_code: code })) as string;
  }

  async leaveHome(homeId: string) {
    check(await this.client.rpc('leave_home', { p_home: homeId }));
  }

  async renameHome(homeId: string, name: string) {
    check(await this.client.from('homes').update({ name: name.trim() }).eq('id', homeId));
  }

  async createInvite(homeId: string) {
    return check(await this.client.rpc('create_invite', { p_home: homeId })) as string;
  }

  async updateMyReminders(homeId: string, patch: ReminderSettings) {
    const me = await this.me();
    const row: Row = {};
    if (patch.notifyExpiry !== undefined) row.notify_expiry = patch.notifyExpiry;
    if (patch.notifyChores !== undefined) row.notify_chores = patch.notifyChores;
    if (patch.notifyUpkeep !== undefined) row.notify_upkeep = patch.notifyUpkeep;
    check(await this.client.from('memberships').update(row).eq('home_id', homeId).eq('user_id', me));
  }

  async loadHome(homeId: string): Promise<HomeSnapshot> {
    const thisMonth = monthStart(today());
    const since = monthStart(addDays(thisMonth, -1));
    const [members, locations, items, chores, completions] = await Promise.all([
      this.client.from('memberships').select('*').eq('home_id', homeId).is('left_at', null),
      this.client.from('locations').select('id, name, kind').eq('home_id', homeId).order('sort'),
      this.client
        .from('items')
        .select('*')
        .eq('home_id', homeId)
        .or(`status.eq.active,finished_at.gte.${thisMonth}`),
      this.client.from('chores').select('*').eq('home_id', homeId).order('created_at'),
      this.client
        .from('chore_completions')
        .select('id, chore_id, user_id, points, completed_on')
        .eq('home_id', homeId)
        .gte('completed_on', since),
    ]);
    const memberRows = check(members) as Row[];
    const names = await this.names(memberRows.map((m) => m.user_id));
    return {
      members: memberRows.map(
        (m): Member => ({
          userId: m.user_id,
          displayName: names.get(m.user_id) ?? 'Someone',
          role: m.role,
          notifyExpiry: m.notify_expiry,
          notifyChores: m.notify_chores,
          notifyUpkeep: m.notify_upkeep,
        }),
      ),
      locations: check(locations) as Location[],
      items: (check(items) as Row[]).map(toItem),
      chores: (check(chores) as Row[]).map(toChore),
      completions: (check(completions) as Row[]).map(
        (c): ChoreCompletion => ({
          id: c.id,
          choreId: c.chore_id,
          userId: c.user_id,
          points: c.points,
          completedOn: c.completed_on,
        }),
      ),
    };
  }

  async addItem(homeId: string, input: NewItem) {
    const me = await this.me();
    check(
      await this.client.from('items').insert({
        home_id: homeId,
        location_id: input.locationId,
        name: input.name.trim(),
        expiry_date: input.expiryDate,
        opened_on: input.openedOn,
        days_good_after_opening: input.daysGoodAfterOpening,
        visibility: input.private ? 'private' : 'shared',
        owner_id: input.private ? me : null,
      }),
    );
  }

  async finishItem(_homeId: string, itemId: string, how: 'used' | 'binned') {
    const me = await this.me();
    check(
      await this.client
        .from('items')
        .update({ status: how, finished_at: new Date().toISOString(), finished_by: me })
        .eq('id', itemId),
    );
  }

  async deleteItem(_homeId: string, itemId: string) {
    check(await this.client.from('items').delete().eq('id', itemId));
  }

  async addChore(homeId: string, input: NewChore) {
    check(
      await this.client.from('chores').insert({
        home_id: homeId,
        title: input.title.trim(),
        assignee_id: input.assigneeId,
        points: input.points,
        repeat_every_days: input.repeatEveryDays,
        next_due: today(),
      }),
    );
  }

  async completeChore(_homeId: string, choreId: string) {
    check(await this.client.rpc('complete_chore', { p_chore: choreId }));
  }

  async uncompleteChore(_homeId: string, completionId: string) {
    check(await this.client.rpc('uncomplete_chore', { p_completion: completionId }));
  }
}
