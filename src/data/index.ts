import type { Backend } from './backend';
import { DemoBackend } from './demo';
import { SupabaseBackend } from './supabase';

/**
 * With EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY set, nook
 * uses Supabase. Without them it runs in demo mode on the device.
 */
export function createBackend(): Backend {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) return new SupabaseBackend(url, key);
  return new DemoBackend();
}
