import type { TodayChore } from '../data/derive';
import { formatShortDay, addDays, today } from '../lib/dates';
import { useTheme } from '../theme/ThemeProvider';
import { useDo } from './Toast';

/** Ticks a chore off, or un-ticks one you did today, and says so. */
export function useToggleChore() {
  const change = useDo();
  const { fun } = useTheme();
  return async ({ chore, done, myCompletionId }: TodayChore): Promise<void> => {
    const { homeId, id, title, points, repeatEveryDays } = chore;
    if (done) {
      if (myCompletionId) await change((b) => b.uncompleteChore(homeId, myCompletionId), `${title} is back to do.`);
      return;
    }
    await change(
      (b) => b.completeChore(homeId, id),
      `${title} done${fun ? `, +${points} ${points === 1 ? 'point' : 'points'}` : ''}.${repeatEveryDays ? ` Next ${formatShortDay(addDays(today(), repeatEveryDays))}.` : ''}`,
      (b, completionId) => b.uncompleteChore(homeId, completionId),
    );
  };
}
