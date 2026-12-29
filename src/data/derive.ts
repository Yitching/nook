import { today as todayFn, type DateOnly } from '../lib/dates';
import { bucket, daysLabel, daysLeft, urgency, expiryDate, type Bucket, type Urgency } from '../lib/expiry';
import { monthStart, pointsByPerson, savedPercent, streak } from '../lib/progress';
import { billsDueSoon } from '../lib/bills';
import { upkeepDueSoon } from '../lib/upkeep';
import type { Bill, Chore, HomeSnapshot, Item, Location, Upkeep } from './types';

export type StockRow = {
  item: Item;
  location: Location | undefined;
  daysLeft: number | null;
  useBy: DateOnly | null;
  urgency: Urgency;
  bucket: Bucket;
  label: string;
  opened: boolean;
};

export function stockRows(snapshot: HomeSnapshot, todayDate: DateOnly = todayFn()): StockRow[] {
  const locations = new Map(snapshot.locations.map((l) => [l.id, l]));
  return snapshot.items
    .filter((i) => i.status === 'active')
    .map((item) => {
      const left = daysLeft(item, todayDate);
      const useBy = expiryDate(item);
      return {
        item,
        location: item.locationId ? locations.get(item.locationId) : undefined,
        daysLeft: left,
        useBy,
        urgency: urgency(left),
        bucket: bucket(left),
        label: daysLabel(left, useBy),
        opened: !!item.openedOn,
      };
    })
    .sort((a, b) => (a.daysLeft ?? 99999) - (b.daysLeft ?? 99999) || a.item.name.localeCompare(b.item.name));
}

/** "you", their name, or someone who isn't in the home any more. For the middle of a sentence. */
export function personWho(snapshot: HomeSnapshot, me: string | null, id: string | null): string {
  if (id && id === me) return 'you';
  return snapshot.members.find((m) => m.userId === id)?.displayName ?? 'someone who’s left';
}

export function choreTitle(snapshot: HomeSnapshot, choreId: string): string {
  return snapshot.chores.find((c) => c.id === choreId)?.title ?? 'A deleted chore';
}

export type TodayChore = {
  chore: Chore;
  done: boolean;
  /** Who really did it, which may not be who it's for. */
  doneBy: string | null;
  /** Set when the current person did it today, so they can undo it. */
  myCompletionId: string | null;
};

export function todaysChores(snapshot: HomeSnapshot, me: string, todayDate: DateOnly = todayFn()): TodayChore[] {
  const doneToday = snapshot.completions.filter((c) => c.completedOn === todayDate);
  return snapshot.chores
    .map((chore) => {
      const completion = doneToday.find((c) => c.choreId === chore.id);
      const due = chore.nextDue !== null && chore.nextDue <= todayDate;
      if (!due && !completion) return null;
      return {
        chore,
        done: !!completion,
        doneBy: completion?.userId ?? null,
        myCompletionId: completion && completion.userId === me ? completion.id : null,
      };
    })
    .filter((c): c is TodayChore => c !== null);
}

export function homeProgress(snapshot: HomeSnapshot, me: string, todayDate: DateOnly = todayFn()) {
  const month = monthStart(todayDate);
  const finished = snapshot.items.filter((i) => i.finishedOn && i.finishedOn >= month);
  const used = finished.filter((i) => i.status === 'used').length;
  const binned = finished.filter((i) => i.status === 'binned').length;
  const activity = [
    ...snapshot.completions.filter((c) => c.userId === me).map((c) => c.completedOn),
    ...snapshot.items.filter((i) => i.finishedBy === me && i.status === 'used' && i.finishedOn).map((i) => i.finishedOn!),
  ];
  const points = pointsByPerson(snapshot.completions, month);
  const leaderboard = snapshot.members
    .map((m) => ({ userId: m.userId, name: m.userId === me ? 'You' : m.displayName, points: points.get(m.userId) ?? 0 }))
    .sort((a, b) => b.points - a.points);
  return {
    used,
    binned,
    savedPercent: savedPercent(used, binned),
    streak: streak(activity, todayDate),
    leaderboard,
    myPoints: points.get(me) ?? 0,
  };
}

export type HomeDue = { chores: TodayChore[]; bills: Bill[]; upkeep: Upkeep[]; food: StockRow[] };

/** What needs you in a home: chores and bills that are yours or anyone's, jobs now due, and food to use up. */
export function homeDue(snapshot: HomeSnapshot, me: string, on: DateOnly = todayFn()): HomeDue {
  const mine = (id: string | null) => id === null || id === me || !snapshot.members.some((m) => m.userId === id);
  return {
    chores: todaysChores(snapshot, me, on).filter((c) => (c.done ? c.doneBy === me : mine(c.chore.assigneeId))),
    bills: billsDueSoon(snapshot.bills, on).map((b) => b.bill).filter((b) => mine(b.payerId)),
    upkeep: upkeepDueSoon(snapshot.upkeep, on).filter((u) => u.upkeep.kind === 'task' && u.days <= 3).map((u) => u.upkeep),
    food: stockRows(snapshot, on).filter((r) => r.bucket === 'expired' || r.bucket === 'soon'),
  };
}

/** "2 chores · 1 bill · 3 to use up", or null when nothing is waiting. */
export function dueSummary({ chores, bills, upkeep, food }: HomeDue): string | null {
  const count = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : null);
  return [
    count(chores.filter((c) => !c.done).length, 'chore', 'chores'), count(bills.length, 'bill', 'bills'),
    count(upkeep.length, 'upkeep job', 'upkeep jobs'), count(food.length, 'to use up', 'to use up'),
  ].filter(Boolean).join(' · ') || null;
}
