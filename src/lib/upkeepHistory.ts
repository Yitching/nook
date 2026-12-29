import type { NewUpkeepRecord, Upkeep, UpkeepRecord } from '../data/types';
import { today, type DateOnly } from './dates';
import { MAX_CENTS } from './money';
import { nextUpkeepDue } from './upkeep';

const KEEP = 50;
type Job = Pick<Upkeep, 'repeatEveryMonths' | 'repeatEveryDays' | 'nextDue' | 'lastDone' | 'history'>;
type Change = Pick<Upkeep, 'nextDue' | 'lastDone' | 'history'>;

const newestFirst = (list: UpkeepRecord[]) => [...list].sort((a, b) => b.doneOn.localeCompare(a.doneOn));

/** Saved history, tidied. A job done before there was a history starts one with the date it had. */
export function readHistory(raw: unknown, lastDone: DateOnly | null): UpkeepRecord[] {
  const list = (Array.isArray(raw) ? raw : []).flatMap((r, i): UpkeepRecord[] => {
    if (!r || typeof r.doneOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.doneOn)) return [];
    return [{
      id: typeof r.id === 'string' ? r.id : `r${i}`,
      doneOn: r.doneOn,
      by: typeof r.by === 'string' ? r.by : null,
      costCents: Number.isInteger(r.costCents) && r.costCents > 0 && r.costCents <= MAX_CENTS ? r.costCents : null,
      note: typeof r.note === 'string' && r.note ? r.note : null,
      ...(r.leaveOut === true ? { leaveOut: true } : null),
      ...(typeof r.at === 'number' ? { at: r.at } : null),
    }];
  });
  if (lastDone && !list.some((r) => r.doneOn >= lastDone)) list.push({ id: `on-${lastDone}`, doneOn: lastDone, by: null, costCents: null, note: null });
  return newestFirst(list);
}

const tidy = (id: string, r: NewUpkeepRecord, at?: number): UpkeepRecord => ({ id, doneOn: r.doneOn, by: r.by, costCents: r.costCents, note: r.note?.trim().slice(0, 200) || null, ...(r.leaveOut ? { leaveOut: true } : null), ...(at ? { at } : null) });

/** Adds a time it was done. The latest one sets when it's next due; filling in an old one doesn't. */
export function recordDone(job: Job, id: string, record: NewUpkeepRecord, at?: number): Change {
  const history = newestFirst([tidy(id, record, at), ...job.history]).slice(0, KEEP);
  if (job.lastDone && record.doneOn < job.lastDone) return { history, lastDone: job.lastDone, nextDue: job.nextDue };
  const next = nextUpkeepDue(job, record.doneOn);
  const old = next && job.nextDue && next < job.nextDue && next < today();
  return { history, lastDone: record.doneOn, nextDue: old ? job.nextDue : next };
}

/** Changes a past record. The due date follows if it was counted from it. */
export function changeRecord(job: Job, id: string, record: NewUpkeepRecord): Change {
  const history = newestFirst(job.history.map((r) => (r.id === id ? tidy(id, record, r.at) : r)));
  const lastDone = history[0]?.doneOn ?? null;
  const counted = job.nextDue && job.lastDone && job.nextDue === nextUpkeepDue(job, job.lastDone);
  return { history, lastDone, nextDue: counted && lastDone ? nextUpkeepDue(job, lastDone) : job.nextDue };
}

/** Takes a record out. When it's next due stays as it is. */
export function removeRecord(job: Job, id: string): Change {
  const history = job.history.filter((r) => r.id !== id);
  return { history, lastDone: history[0]?.doneOn ?? null, nextDue: job.nextDue };
}
