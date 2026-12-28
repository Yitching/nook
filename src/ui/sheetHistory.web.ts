import { useEffect, useEffectEvent } from 'react';

// While a sheet is open, or a form has something typed in it, there is one
// extra history entry, so the phone's Back button does something here and
// doesn't leave the screen. The router must never see these steps, and only
// one may be on its way in or out at a time.
let settled: Promise<void> = Promise.resolve();

/** Calls `onBack` when Back is pressed while `on`. */
export function useBackCloses(on: boolean, onBack: () => void): void {
  const back = useEffectEvent(onBack);
  useEffect(() => {
    if (!on) return;
    let state: 'waiting' | 'in' | 'out' = 'waiting';
    const onPop = (e: PopStateEvent) => {
      e.stopImmediatePropagation();
      window.removeEventListener('popstate', onPop, true);
      state = 'out';
      back();
    };
    void settled.then(() => {
      if (state !== 'waiting') return;
      window.history.pushState(window.history.state, '');
      window.addEventListener('popstate', onPop, true);
      state = 'in';
    });
    return () => {
      const was = state;
      state = 'out';
      if (was !== 'in') return;
      window.removeEventListener('popstate', onPop, true);
      // Closed another way: take the extra entry out again.
      settled = new Promise((done) => {
        const swallow = (e: PopStateEvent) => {
          e.stopImmediatePropagation();
          finish();
        };
        const finish = () => {
          clearTimeout(timer);
          window.removeEventListener('popstate', swallow, true);
          done();
        };
        const timer = setTimeout(finish, 500);
        window.addEventListener('popstate', swallow, true);
        window.history.back();
      });
    };
  }, [on]);
}

/** Runs `next` (going to another screen) once whatever is closing has tidied up. */
export function afterSheet(next: () => void): void {
  setTimeout(() => void settled.then(next), 30);
}
