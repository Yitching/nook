import { addDays, daysBetween, formatDay, formatMonthYear, type DateOnly } from './dates';

export type ExpiryInput = {
  expiryDate: DateOnly | null;
  openedOn: DateOnly | null;
  daysGoodAfterOpening: number | null;
};

export type Urgency = 'hot' | 'warm' | 'ok' | 'none';
export type Bucket = 'expired' | 'soon' | 'later' | 'undated';

/** The date that comes first: the printed one, or the shelf life after opening. */
export function expiryDate(item: ExpiryInput): DateOnly | null {
  const afterOpening =
    item.openedOn && item.daysGoodAfterOpening
      ? addDays(item.openedOn, item.daysGoodAfterOpening)
      : null;
  if (item.expiryDate && afterOpening) {
    return afterOpening < item.expiryDate ? afterOpening : item.expiryDate;
  }
  return item.expiryDate ?? afterOpening;
}

/** Why the use-by date is what it is, for the Add item screen. */
export function expiryReason(item: ExpiryInput): 'printed' | 'opened' | null {
  const date = expiryDate(item);
  if (!date) return null;
  if (item.openedOn && item.daysGoodAfterOpening && date === addDays(item.openedOn, item.daysGoodAfterOpening)) {
    return item.expiryDate === date ? 'printed' : 'opened';
  }
  return 'printed';
}

export function daysLeft(item: ExpiryInput, todayDate: DateOnly): number | null {
  const date = expiryDate(item);
  return date ? daysBetween(todayDate, date) : null;
}

export function urgency(days: number | null): Urgency {
  if (days === null) return 'none';
  if (days <= 0) return 'hot';
  if (days <= 7) return 'warm';
  return 'ok';
}

export function bucket(days: number | null): Bucket {
  if (days === null) return 'undated';
  if (days < 0) return 'expired';
  if (days <= 7) return 'soon';
  return 'later';
}

/** Short label for a chip: "Today", "Tomorrow", "2 weeks", "Oct 2027", "3 days ago". */
export function daysLabel(days: number | null, useBy: DateOnly | null): string {
  if (days === null || useBy === null) return 'No date';
  if (days < 0) return days === -1 ? 'Yesterday' : `${-days} days ago`;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 14) return `${days} days`;
  if (days < 60) return `${Math.round(days / 7)} weeks`;
  if (days < 300) return `${Math.round(days / 30)} months`;
  return formatMonthYear(useBy);
}

export function useBySentence(item: ExpiryInput): string {
  const date = expiryDate(item);
  if (!date) return 'Add a date and nook will remind you before it goes off.';
  const reason = expiryReason(item);
  if (reason === 'opened') {
    return `Use by ${formatDay(date)}. That’s sooner than the date on the pack, because it’s open.`;
  }
  return `Use by ${formatDay(date)}. We’ll remind you before then.`;
}

/** Common "good for … once open" choices, in days. */
export const SHELF_LIFE_CHOICES = [
  { label: '3 days', days: 3 },
  { label: '1 week', days: 7 },
  { label: '28 days', days: 28 },
  { label: '3 months', days: 90 },
  { label: '6 months', days: 182 },
  { label: '12 months', days: 365 },
] as const;
