import { getRandomValues } from 'expo-crypto';

/** Cryptographically random integers in [0, max). Hermes has no Web Crypto, so use expo-crypto. */
export function randomInts(count: number, max: number): number[] {
  const bytes = getRandomValues(new Uint32Array(count));
  return Array.from(bytes, (b) => b % max);
}
