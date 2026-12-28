const TICKED = '[role=checkbox],[role=switch],[role=radio],[role=tab]';

/**
 * React Native Web only lets Enter press things that aren't buttons. Browsers
 * use Space for tick boxes, switches, radios and tabs, and arrows to move
 * within a group of radios or tabs.
 */
export function fixKeyboard(): () => void {
  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (!el.matches?.(TICKED) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) el.click();
      return;
    }
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    const group = step ? el.closest('[role=radiogroup],[role=tablist]') : null;
    if (!group) return;
    const role = el.getAttribute('role');
    const all = [...group.querySelectorAll<HTMLElement>(`[role=${role}]`)];
    const next = all[(all.indexOf(el) + step + all.length) % all.length];
    e.preventDefault();
    next.focus();
    if (role === 'radio') next.click();
  };
  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
}
