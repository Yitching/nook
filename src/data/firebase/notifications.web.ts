import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import { registerServiceWorker } from '../../lib/serviceWorker';
import type { DeviceNotifications } from '../backend';

const STORAGE_KEY = 'nook-device';

function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

function isInstalled(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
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
        return { ok: false, reason: 'Notifications are blocked for nook. Allow them in your browser’s site settings, then come back.' };
      }
      return { ok: true };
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
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('nook needs permission to show notifications.');
      try {
        await saveDevice(uid, await token());
      } catch (e) {
        console.warn('Turning on notifications failed', e);
        throw new Error('Couldn’t turn on notifications on this device. Please try again later.');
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
      const response = await fetch('/api/test-notification', {
        method: 'POST',
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? 'Couldn’t send a test notification. Try again later.');
      }
    },
  };
}
