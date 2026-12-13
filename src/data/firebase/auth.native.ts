import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';

// getReactNativePersistence is only in the react-native build of firebase/auth,
// which Metro picks on phones; the default type definitions don't list it.
const { getReactNativePersistence } = FirebaseAuth as unknown as {
  getReactNativePersistence: (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;
};

/** On phones, keep people signed in with AsyncStorage. */
export function makeAuth(app: FirebaseApp): FirebaseAuth.Auth {
  return FirebaseAuth.initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
}
