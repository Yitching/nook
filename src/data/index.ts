import type { Backend } from './backend';
import { DemoBackend } from './demo';
import { createFirebaseBackend, readFirebaseConfig } from './firebase';

/**
 * Uses Firebase when EXPO_PUBLIC_FIREBASE_API_KEY and
 * EXPO_PUBLIC_FIREBASE_PROJECT_ID are set; otherwise demo mode, with sample
 * data on the device.
 */
export function createBackend(): Backend {
  const firebase = readFirebaseConfig();
  if (firebase) return createFirebaseBackend(firebase);
  return new DemoBackend();
}
