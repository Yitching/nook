/** Cryptographically random integers in [0, max). Browsers and Node have Web Crypto. */
export function randomInts(count: number, max: number): number[] {
  const bytes = new Uint32Array(count);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b % max);
}
