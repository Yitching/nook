import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Backend } from './backend';
import { createBackend } from './index';
import type { HomeSnapshot, HomeSummary, Profile } from './types';

const ACTIVE_HOME_KEY = 'nook-active-home';
const OTHERS_KEPT = 5 * 60_000;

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
  /** On the way to another home: nothing should be added until it's there. */
  switching: boolean;
  /** The homes you're in but not looking at, as they were a few minutes ago. */
  otherHomes: Record<string, HomeSnapshot>;
  /** Loads them again if that was a while ago, or always with `now`. */
  refreshOthers(now?: boolean): Promise<void>;
  /** While true, changes reload the other homes as well. */
  keepOthersFresh(on: boolean): void;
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
  const [switching, setSwitching] = useState(false);
  const [otherHomes, setOtherHomes] = useState<Record<string, HomeSnapshot>>({});
  const loadSeq = useRef(0);
  const othersAt = useRef<{ key: string; time: number }>({ key: '', time: 0 });
  const othersFresh = useRef(false);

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
          // The next person to sign in here mustn't see them.
          setOtherHomes({});
          othersAt.current = { key: '', time: 0 };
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
      setSwitching(true);
      try {
        await AsyncStorage.setItem(ACTIVE_HOME_KEY, id);
        await load(id);
      } finally {
        setSwitching(false);
      }
    },
    [load],
  );

  const refreshOthers = useCallback(
    async (now = false) => {
      const ids = homes.map((h) => h.id).filter((id) => id !== activeId);
      const key = `${me} ${ids.join(' ')}`;
      if (!now && othersAt.current.key === key && Date.now() - othersAt.current.time < OTHERS_KEPT) return;
      othersAt.current = { key, time: Date.now() };
      // One that can't be loaded is left out, rather than getting in the way.
      const loaded = await Promise.all(ids.map((id) => backend.loadHome(id).then((s) => [id, s] as const, () => null)));
      if (othersAt.current.key === key) setOtherHomes(Object.fromEntries(loaded.filter((l) => l !== null)));
    },
    [backend, homes, activeId, me],
  );
  const keepOthersFresh = useCallback((on: boolean) => { othersFresh.current = on; }, []);

  const refresh = useCallback(() => load(activeId), [load, activeId]);

  const act = useCallback(
    async <T,>(change: (b: Backend) => Promise<T>): Promise<T> => {
      const result = await change(backend);
      await Promise.all([load(activeId), othersFresh.current ? refreshOthers(true) : null]);
      return result;
    },
    [backend, load, activeId, refreshOthers],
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
      switching,
      otherHomes,
      refreshOthers,
      keepOthersFresh,
      refresh,
      act,
      updateProfile,
    }),
    [backend, status, error, me, profile, homes, activeId, snapshot, setActiveHome, switching, otherHomes, refreshOthers, keepOthersFresh, refresh, act, updateProfile],
  );

  return <NookContext.Provider value={value}>{children}</NookContext.Provider>;
}

export function useNook(): NookContextValue {
  const ctx = useContext(NookContext);
  if (!ctx) throw new Error('useNook must be used inside <NookProvider>');
  return ctx;
}
