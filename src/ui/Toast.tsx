import { usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Backend } from '../data/backend';
import { useNook } from '../data/NookProvider';
import { useTheme } from '../theme/ThemeProvider';
import { Txt } from './kit';

type Toast = { text: string; undo?: () => Promise<unknown> };

const TABS = ['/', '/stock', '/lists', '/chores', '/bills'];

const ToastContext = createContext<(toast: Toast) => void>(() => {});

/** Says what just happened, at the bottom of whichever screen is showing, with Undo when there is one. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null);
  const [busy, setBusy] = useState(false);
  const count = useRef(0);
  const shownAt = useRef(0);
  const path = usePathname();
  const show = useCallback((t: Toast) => {
    setBusy(false);
    shownAt.current = Date.now();
    setToast({ ...t, key: ++count.current });
  }, []);
  // A form says what it did as it closes, so that message moves on with you. Any other stays behind.
  const from = useRef(path);
  useEffect(() => {
    const closedAForm = !TABS.includes(from.current) && Date.now() - shownAt.current < 1500;
    if (from.current !== path && !closedAForm) setToast(null);
    from.current = path;
  }, [path]);

  useEffect(() => {
    if (!toast || busy) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => {
      timer = setTimeout(() => {
        // Someone on a keyboard is still on it.
        if (Platform.OS === 'web' && document.querySelector('[role=status] :focus-visible')) wait(3_000);
        else setToast(null);
      }, ms);
    };
    wait(toast.undo ? 15_000 : 6_000);
    return () => clearTimeout(timer);
  }, [toast, busy]);

  const undo = async () => {
    setBusy(true);
    try {
      await toast?.undo?.();
      show({ text: 'Undone.' });
    } catch (e) {
      show({ text: e instanceof Error ? e.message : 'Couldn’t undo that.' });
    }
  };

  return (
    <ToastContext.Provider value={show}>
      {children}
      <ToastBar toast={toast} busy={busy} onUndo={undo} onClose={() => setToast(null)} />
    </ToastContext.Provider>
  );
}

function ToastBar({ toast, busy, onUndo, onClose }: { toast: Toast | null; busy: boolean; onUndo(): void; onClose(): void }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const c = theme.colors;
  const undoButton = useRef<ComponentRef<typeof View>>(null);
  const closeButton = useRef<ComponentRef<typeof View>>(null);
  // Removing a row can leave the keyboard nowhere. Carry on from Undo then.
  useEffect(() => {
    if (Platform.OS !== 'web' || !toast) return;
    const timer = setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body) ((undoButton.current ?? closeButton.current) as unknown as HTMLElement | null)?.focus({ preventScroll: true });
    }, 400);
    return () => clearTimeout(timer);
  }, [toast]);
  // Clear of the tab bar, and of the Add button on the tabs that have one.
  const above = ['/stock', '/chores'].includes(path) ? 162 : ['/', '/lists', '/bills'].includes(path) ? 94 : path === '/add-item' ? 88 : path === '/put-away' ? 92 : 20;
  return (
    <View
      role="status"
      aria-live="polite"
      style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + above, paddingHorizontal: 16, alignItems: 'center', pointerEvents: 'box-none' }}
    >
      {toast ? (
        <View style={{ width: '100%', maxWidth: 520, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', columnGap: 4, paddingLeft: 16, paddingRight: 4, paddingVertical: 4, borderRadius: 16, backgroundColor: c.ink, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8 }}>
          <Txt variant="bold" size={15} color={c.bg} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130, paddingVertical: 10 }}>{toast.text}</Txt>
          {toast.undo ? (
            <Pressable ref={undoButton} accessibilityRole="button" disabled={busy} onPress={onUndo} style={{ minHeight: 48, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}>
              <Txt variant="heavy" size={16} color={c.bg} style={{ textDecorationLine: 'underline' }}>Undo</Txt>
            </Pressable>
          ) : null}
            <Pressable ref={closeButton} accessibilityRole="button" accessibilityLabel="Dismiss message" onPress={onClose} style={{ minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' }}>
              <Txt variant="heavy" size={16} color={c.bg}>✕</Txt>
            </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/**
 * Makes a change, then says so. `undo` gets what the change returned. Anything
 * that goes wrong is said too. Returns whether it worked.
 */
export function useDo() {
  const { act } = useNook();
  const toast = useToast();
  return useMemo(
    () =>
      async <T,>(change: (b: Backend) => Promise<T>, said?: string, undo?: (b: Backend, result: T) => Promise<unknown>): Promise<boolean> => {
        try {
          const result = await act(change);
          if (said) toast({ text: said, undo: undo && (() => act((b) => undo(b, result))) });
          return true;
        } catch (e) {
          toast({ text: e instanceof Error ? e.message : 'Something went wrong. Try again.' });
          return false;
        }
      },
    [act, toast],
  );
}
