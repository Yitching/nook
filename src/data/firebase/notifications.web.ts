import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import { registerServiceWorker } from '../../lib/serviceWorker';
import { NotAllowedError, type DeviceNotifications } from '../backend';

const STORAGE_KEY = 'nook-device';

function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

function isInstalled(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Websites can't open the phone's settings page, so spell out the way there. */
function stepsToAllow(): string[] {
  if (isIOS()) return ['Open your iPhone’s Settings app.', 'Tap Notifications, then nook.', 'Turn on Allow Notifications.', 'Come back to nook.'];
  if (!/Android/.test(navigator.userAgent)) {
    return ['Click the icon just left of the web address.', 'Find Notifications, and choose Allow.', 'Come back to nook.'];
  }
  // The browser keeps its own list of blocked sites, apart from the phone's setting for the app.
  const samsung = /SamsungBrowser/.test(navigator.userAgent);
  const steps = samsung
    ? ['Open Samsung Browser, tap ☰, then Settings.', 'Find Notifications. It may be under Sites and downloads, then Site permissions.']
    : ['Open Chrome, tap ⋮, then Settings.', 'Tap Site settings, then Notifications.'];
  steps.push(`Find ${location.hostname} and allow it.`);
  if (isInstalled()) steps.push('Still blocked? Press and hold the nook icon, tap App info, and turn on Notifications.');
  steps.push('Come back to nook.');
  return steps;
}

async function idFor(token: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  return Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

function timeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Rejects if a step never answers, so the switch can't hang without saying why. */
function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('Timed out'), { code: 'timed-out' })), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** Resolves when the service worker (public/sw.js) says a push got here. */
function waitForPush() {
  let stop = () => {};
  const result = new Promise<'shown' | 'notShown'>((resolve) => {
    const listen = (event: MessageEvent) => {
      if (event.data?.type === 'nook-push') resolve(event.data.shown ? 'shown' : 'notShown');
    };
    navigator.serviceWorker.addEventListener('message', listen);
    navigator.serviceWorker.startMessages();
    stop = () => navigator.serviceWorker.removeEventListener('message', listen);
  });
  return { result, stop };
}

function codeOf(e: unknown): string {
  const { code, name } = (e ?? {}) as { code?: unknown; name?: unknown };
  return typeof code === 'string' ? code : typeof name === 'string' ? name : 'unknown';
}

type Saved = { uid: string; id: string };

function saved(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

/**
 * Web push through Firebase Cloud Messaging. Each browser that turns
 * notifications on gets a token, saved under users/{uid}/devices; the
 * server's morning job sends to those (api/daily-reminders.ts).
 */
export function makeNotifications({ app, auth, db }: { app: FirebaseApp; auth: Auth; db: Firestore }): DeviceNotifications | null {
  const vapidKey = process.env.EXPO_PUBLIC_FIREBASE_VAPID_KEY;
  if (typeof window === 'undefined') return null;

  const messaging = async () => {
    if (!vapidKey || !(await isSupported().catch(() => false))) return null;
    return getMessaging(app);
  };

  const token = async (): Promise<string> => {
    const m = await messaging();
    const registration = await registerServiceWorker();
    if (!m || !registration) throw new Error('Notifications aren’t available in this browser.');
    return getToken(m, { vapidKey, serviceWorkerRegistration: registration });
  };

  const saveDevice = async (uid: string, t: string) => {
    const id = await idFor(t);
    await setDoc(doc(db, 'users', uid, 'devices', id), { token: t, platform: 'web', timeZone: timeZone(), updatedAt: serverTimestamp() });
    const before = saved();
    if (before && before.uid === uid && before.id !== id) {
      await deleteDoc(doc(db, 'users', uid, 'devices', before.id)).catch(() => {});
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ uid, id } satisfies Saved));
  };

  return {
    async availability() {
      if (isIOS() && !isInstalled()) {
        return { ok: false, reason: 'On iPhone, first add nook to your Home Screen: tap Share, then “Add to Home Screen”. Then open nook from there.' };
      }
      if (!vapidKey) return { ok: false, reason: 'Notifications aren’t set up for this copy of nook yet.' };
      if (!('Notification' in window) || !(await messaging())) {
        return { ok: false, reason: 'This browser can’t show notifications from nook.' };
      }
      if (Notification.permission === 'denied') {
        return { ok: false, reason: 'Notifications are blocked for nook.', steps: stepsToAllow() };
      }
      return { ok: true };
    },

    async isAllowed() {
      return Notification.permission === 'granted';
    },

    onAllowedChange(callback) {
      let status: PermissionStatus | null = null;
      let stopped = false;
      navigator.permissions
        ?.query({ name: 'notifications' })
        .then((s) => {
          if (stopped) return;
          status = s;
          s.addEventListener('change', callback);
        })
        .catch(() => {});
      return () => {
        stopped = true;
        status?.removeEventListener('change', callback);
      };
    },

    async isEnabled() {
      const uid = auth.currentUser?.uid;
      const s = saved();
      if (!uid || !s || s.uid !== uid || !('Notification' in window) || Notification.permission !== 'granted') return false;
      // Tokens change now and then; keep the saved one fresh.
      try {
        await saveDevice(uid, await token());
      } catch {
        // Keep what we have; the server drops tokens that stop working.
      }
      return true;
    },

    async enable() {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Please sign in again.');
      const permission = await within(30_000, Notification.requestPermission()).catch(() => 'default' as const);
      if (permission === 'denied') {
        throw new NotAllowedError('Notifications are blocked for nook.', stepsToAllow());
      }
      if (permission !== 'granted') {
        throw new NotAllowedError('Notifications aren’t allowed yet. Try the switch again and choose Allow.', stepsToAllow());
      }
      let t: string;
      try {
        t = await within(30_000, token());
      } catch (e) {
        console.warn('Getting a notification token failed', e);
        throw new Error(`Couldn’t connect this device to Google’s notification service. (${codeOf(e)})`);
      }
      try {
        await within(20_000, saveDevice(uid, t));
      } catch (e) {
        console.warn('Saving this device failed', e);
        throw new Error(
          codeOf(e) === 'permission-denied'
            ? 'The database didn’t allow this device to be saved. Its rules need updating in Firebase.'
            : `Couldn’t save this device. (${codeOf(e)})`,
        );
      }
    },

    async disable() {
      const s = saved();
      localStorage.removeItem(STORAGE_KEY);
      if (s && auth.currentUser?.uid === s.uid) {
        await deleteDoc(doc(db, 'users', s.uid, 'devices', s.id)).catch(() => {});
      }
      const m = await messaging();
      if (m) await deleteToken(m).catch(() => {});
    },

    async sendTest() {
      const user = auth.currentUser;
      if (!user) throw new Error('Please sign in again.');
      // Listen before sending: it can arrive before the server answers.
      const arrival = waitForPush();
      try {
        const response = await fetch('/api/test-notification', {
          method: 'POST',
          headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error ?? 'Couldn’t send a test notification. Try again later.');
        }
        return await within(20_000, arrival.result).catch(() => 'notArrived' as const);
      } finally {
        arrival.stop();
      }
    },
  };
}
