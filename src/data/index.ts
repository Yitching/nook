import type { Backend } from './backend';
import { DemoBackend } from './demo';
import { createFirebaseBackend, readFirebaseConfig } from './firebase';
import { SupabaseBackend } from './supabase';

/**
 * Picks the data source from the EXPO_PUBLIC_* settings:
 * - Firebase, when EXPO_PUBLIC_FIREBASE_API_KEY and EXPO_PUBLIC_FIREBASE_PROJECT_ID are set
 * - otherwise Supabase, when EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set
 * - otherwise demo mode, with sample data on the device
 */
export function createBackend(): Backend {
  const firebase = readFirebaseConfig();
  if (firebase) return createFirebaseBackend(firebase);
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) return new SupabaseBackend(url, key);
  return new DemoBackend();
}
