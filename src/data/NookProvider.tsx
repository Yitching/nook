import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Backend } from './backend';
import { createBackend } from './index';
import type { HomeSnapshot, HomeSummary, Profile } from './types';

const ACTIVE_HOME_KEY = 'nook-active-home';

export type NookStatus = 'loading' | 'signedOut' | 'noHomes' | 'ready' | 'error';

type NookContextValue = {
  backend: Backend;
  status: NookStatus;
  error: string | null;
  me: string | null;
  profile: Profile | null;
  homes: HomeSummary[];
  activeHome: HomeSummary | null;
  snapshot: HomeSnapshot | null;
  setActiveHome(id: string): Promise<void>;
  /** Reloads everything after a change elsewhere. */
  refresh(): Promise<void>;
  /** Runs a change against the backend, then reloads. Gives back what the change returned. */
  act<T>(change: (backend: Backend) => Promise<T>): Promise<T>;
  /** Changes the profile immediately on screen, then saves it. */
  updateProfile(patch: Partial<Omit<Profile, 'id'>>): Promise<void>;
};

const NookContext = createContext<NookContextValue | null>(null);

export function NookProvider({ children, backend: given }: { children: ReactNode; backend?: Backend }) {
  const backend = useMemo(() => given ?? createBackend(), [given]);
  const [status, setStatus] = useState<NookStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [homes, setHomes] = useState<HomeSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<HomeSnapshot | null>(null);
  const loadSeq = useRef(0);

  const load = useCallback(
    async (preferredHome?: string | null) => {
      const seq = ++loadSeq.current;
      try {
        const userId = await backend.currentUserId();
        if (seq !== loadSeq.current) return;
        setMe(userId);
        if (!userId) {
          setProfile(null);
          setHomes([]);
          setSnapshot(null);
          setStatus('signedOut');
          return;
        }
        const [nextProfile, nextHomes, saved] = await Promise.all([
          backend.getProfile(),
          backend.listHomes(),
          AsyncStorage.getItem(ACTIVE_HOME_KEY),
        ]);
        if (seq !== loadSeq.current) return;
        setProfile(nextProfile);
        setHomes(nextHomes);
        if (nextHomes.length === 0) {
          setActiveId(null);
          setSnapshot(null);
          setStatus('noHomes');
          return;
        }
        const wanted = preferredHome ?? saved;
        const home = nextHomes.find((h) => h.id === wanted) ?? nextHomes[0];
        const nextSnapshot = await backend.loadHome(home.id);
        if (seq !== loadSeq.current) return;
        setActiveId(home.id);
        setSnapshot(nextSnapshot);
        setError(null);
        setStatus('ready');
      } catch (e) {
        if (seq !== loadSeq.current) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      }
    },
    [backend],
  );

  useEffect(() => {
    // load() only sets state after awaiting the backend, so this does not render synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    return backend.onAuthChange(() => load());
  }, [backend, load]);

  // Live updates: when anyone in the home changes something, reload shortly
  // after. A burst of changes (ticking off a whole list) reloads once.
  useEffect(() => {
    if (status !== 'ready' || !activeId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = backend.watchHome(activeId, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => load(activeId), 400);
    });
    return () => {
      if (timer) clearTimeout(timer);
      stop();
    };
  }, [backend, status, activeId, load]);

  const setActiveHome = useCallback(
    async (id: string) => {
      await AsyncStorage.setItem(ACTIVE_HOME_KEY, id);
      await load(id);
    },
    [load],
  );

  const refresh = useCallback(() => load(activeId), [load, activeId]);

  const act = useCallback(
    async <T,>(change: (b: Backend) => Promise<T>): Promise<T> => {
      const result = await change(backend);
      await load(activeId);
      return result;
    },
    [backend, load, activeId],
  );

  const updateProfile = useCallback(
    async (patch: Partial<Omit<Profile, 'id'>>) => {
      setProfile((p) => (p ? { ...p, ...patch } : p));
      await backend.updateProfile(patch);
    },
    [backend],
  );

  const value = useMemo<NookContextValue>(
    () => ({
      backend,
      status,
      error,
      me,
      profile,
      homes,
      activeHome: homes.find((h) => h.id === activeId) ?? null,
      snapshot,
      setActiveHome,
      refresh,
      act,
      updateProfile,
    }),
    [backend, status, error, me, profile, homes, activeId, snapshot, setActiveHome, refresh, act, updateProfile],
  );

  return <NookContext.Provider value={value}>{children}</NookContext.Provider>;
}

export function useNook(): NookContextValue {
  const ctx = useContext(NookContext);
  if (!ctx) throw new Error('useNook must be used inside <NookProvider>');
  return ctx;
}
