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

/** Reads `12 Jun 2026`, `12/6/2026` (day first) or `2026-06-12`. */
export function parseUserDate(input: string): DateOnly | null {
  const s = input.trim();
  if (!s) return null;
  let y: number, m: number, d: number;
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const slash = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  const words = s.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{2,4})$/);
  if (iso) {
    [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (slash) {
    [d, m, y] = [Number(slash[1]), Number(slash[2]), Number(slash[3])];
  } else if (words) {
    const idx = MONTHS.findIndex((name) => words[2].toLowerCase().startsWith(name.toLowerCase()));
    if (idx < 0) return null;
    [d, m, y] = [Number(words[1]), idx + 1, Number(words[3])];
  } else {
    return null;
  }
  if (y < 100) y += 2000;
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return toDateOnly(date);
}
