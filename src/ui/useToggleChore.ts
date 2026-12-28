import type { TodayChore } from '../data/derive';
import { formatShortDay, addDays, today } from '../lib/dates';
import { useDo } from './Toast';

/** Ticks a chore off, or un-ticks one you did today, and says so. */
export function useToggleChore() {
  const change = useDo();
  return async ({ chore, done, myCompletionId }: TodayChore): Promise<void> => {
    const { homeId, id, title, repeatEveryDays } = chore;
    if (done) {
      if (myCompletionId) await change((b) => b.uncompleteChore(homeId, myCompletionId), `${title} is back to do.`);
      return;
    }
    await change(
      (b) => b.completeChore(homeId, id),
      `${title} done.${repeatEveryDays ? ` Next ${formatShortDay(addDays(today(), repeatEveryDays))}.` : ''}`,
      (b, completionId) => b.uncompleteChore(homeId, completionId),
    );
  };
}
