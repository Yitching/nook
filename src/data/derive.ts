import { today as todayFn, type DateOnly } from '../lib/dates';
import { bucket, daysLabel, daysLeft, urgency, expiryDate, type Bucket, type Urgency } from '../lib/expiry';
import { monthStart, pointsByPerson, savedPercent, streak } from '../lib/progress';
import type { Chore, HomeSnapshot, Item, Location } from './types';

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
