import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { makeAuth } from './auth';
import { FirebaseBackend } from './backend';
import { makeConnections } from './connections';
import { makeNotifications } from './notifications';

/** The web app config from the Firebase console, read from EXPO_PUBLIC_FIREBASE_* settings. */
export function readFirebaseConfig(): FirebaseOptions | null {
  const apiKey = process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  if (!apiKey || !projectId) return null;
  return {
    apiKey,
    projectId,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    // The app ID looks like 1:<sender id>:web:<hash>, so the sender ID needn't be set separately.
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || process.env.EXPO_PUBLIC_FIREBASE_APP_ID?.split(':')[1],
  };
}

export function createFirebaseBackend(config: FirebaseOptions): FirebaseBackend {
  const app = initializeApp(config);
  const auth = makeAuth(app);
  const db = getFirestore(app);
  // For local testing against `firebase emulators:start`.
  if (process.env.EXPO_PUBLIC_FIREBASE_USE_EMULATORS === '1') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return new FirebaseBackend({ auth, db, notifications: makeNotifications({ app, auth, db }), connections: makeConnections({ auth }) });
}
