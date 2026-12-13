import type { FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

/** On the web Firebase keeps you signed in with IndexedDB. */
export function makeAuth(app: FirebaseApp): Auth {
  return getAuth(app);
}
