import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { DeviceNotifications } from '../backend';

/** The phone apps don't have push notifications yet; the web app does (notifications.web.ts). */
export function makeNotifications(_: { app: FirebaseApp; auth: Auth; db: Firestore }): DeviceNotifications | null {
  return null;
}
