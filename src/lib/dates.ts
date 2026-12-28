/** Dates without times are plain `YYYY-MM-DD` strings in the person's local time. */
export type DateOnly = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateOnly(d: Date): DateOnly {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(now: Date = new Date()): DateOnly {
  return toDateOnly(now);
}

function parse(d: DateOnly): Date {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
}

export function addDays(d: DateOnly, days: number): DateOnly {
  const date = parse(d);
  date.setDate(date.getDate() + days);
  return toDateOnly(date);
}

/** Same day of the month, n months on; clamps to the month's last day (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(d: DateOnly, months: number): DateOnly {
  const date = parse(d);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toDateOnly(date);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: DateOnly, to: DateOnly): number {
  const ms = parse(to).getTime() - parse(from).getTime();
  return Math.round(ms / 86_400_000);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatDay(d: DateOnly): string {
  const date = parse(d);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatShortDay(d: DateOnly): string {
  const date = parse(d);
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export function formatMonthYear(d: DateOnly): string {
  const date = parse(d);
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** A month as calendar rows of 7, Monday first, with null where the month hasn't started or has ended. */
export function monthGrid(d: DateOnly): (DateOnly | null)[][] {
  const first = parse(`${d.slice(0, 8)}01`);
  const blanks = (first.getDay() + 6) % 7;
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (DateOnly | null)[] = [
    ...Array.from({ length: blanks }, () => null),
    ...Array.from({ length: count }, (_, i) => `${d.slice(0, 8)}${pad(i + 1)}`),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

function realDate(y: number, m: number, d: number): DateOnly | null {
  const year = y < 100 ? y + 2000 : y;
  const date = new Date(year, m - 1, d);
  if (date.getFullYear() !== year || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return toDateOnly(date);
}

function lastOfMonth(y: number, m: number): DateOnly | null {
  if (m < 1 || m > 12) return null;
  const year = y < 100 ? y + 2000 : y;
  return toDateOnly(new Date(year, m, 0));
}

/** The nearest such day still to come, or already gone for things in the past. */
function withoutYear(m: number, d: number, past: boolean, on: DateOnly): DateOnly | null {
  const year = Number(on.slice(0, 4));
  // Up to 8 years apart, for 29 February.
  for (let n = 0; n <= 8; n++) {
    const date = realDate(past ? year - n : year + n, m, d);
    if (date && (past ? date <= on : date >= on)) return date;
  }
  return null;
}

/**
 * Reads what people type for a date, day first: `12 Jun 2026`, `12/6/26`,
 * `120626`, `2026-06-12`; without a year, `12 Jun` or `12/6`; a month on its
 * own, `Jun 2026`, meaning its last day, as on food packs; and `today`,
 * `tomorrow`, `5 days`, `2 weeks`. `past` is for things that already happened.
 */
export function parseUserDate(input: string, { past = false, on = today() }: { past?: boolean; on?: DateOnly } = {}): DateOnly | null {
  const s = input.trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]* (?=\d)/, '');
  if (!s) return null;
  const month = (word: string) => MONTHS.findIndex((name) => word.startsWith(name.toLowerCase())) + 1;
  let m: RegExpMatchArray | null;

  if (s === 'today') return on;
  if (s === 'tomorrow') return addDays(on, 1);
  if (s === 'yesterday') return addDays(on, -1);
  if ((m = s.match(/^(?:in )?(\d{1,3}|a|an|one) (day|week|month|year)s?( ago)?$/))) {
    const n = (Number(m[1]) || 1) * (past || m[3] ? -1 : 1);
    return m[2] === 'day' ? addDays(on, n) : m[2] === 'week' ? addDays(on, n * 7) : addMonths(on, m[2] === 'month' ? n : n * 12);
  }
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return realDate(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4}|\d{2})$/))) return realDate(+m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{2})(\d{2})(\d{4}|\d{2})$/))) return realDate(+m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)? ?([a-z]{3,})\.? ?(\d{4}|\d{2})$/))) return month(m[2]) ? realDate(+m[3], month(m[2]), +m[1]) : null;
  if ((m = s.match(/^(\d{1,2})[/-](\d{4})$/))) return lastOfMonth(+m[2], +m[1]);
  if ((m = s.match(/^([a-z]{3,})\.? ?(\d{4})$/))) return month(m[1]) ? lastOfMonth(+m[2], month(m[1])) : null;
  if ((m = s.match(/^(\d{1,2})[/. -](\d{1,2})$/))) return withoutYear(+m[2], +m[1], past, on);
  if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)? ?([a-z]{3,})$/))) return month(m[2]) ? withoutYear(month(m[2]), +m[1], past, on) : null;
  if ((m = s.match(/^([a-z]{3,}) (\d{1,2})$/))) return month(m[1]) ? withoutYear(month(m[1]), +m[2], past, on) : null;
  return null;
}
