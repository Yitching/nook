import { useEffect, useEffectEvent } from 'react';

// Opening a sheet adds a history entry, so the phone's Back button closes the
// sheet and not the screen. The router must never see these steps.
let leaving: Promise<void> = Promise.resolve();

export function useBackCloses(open: boolean, onClose: () => void): void {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!open) return;
    let backed = false;
    window.history.pushState(window.history.state, '');
    const onPop = (e: PopStateEvent) => {
      e.stopImmediatePropagation();
      window.removeEventListener('popstate', onPop, true);
      backed = true;
      close();
    };
    window.addEventListener('popstate', onPop, true);
    return () => {
      if (backed) return;
      window.removeEventListener('popstate', onPop, true);
      // Closed another way: take the extra entry out again.
      leaving = new Promise((done) => {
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
  }, [open]);
}

/** Runs `next` (going to another screen) once a sheet that's closing has tidied up. */
export function afterSheet(next: () => void): void {
  setTimeout(() => void leaving.then(next), 30);
}
