/** Money is kept in whole cents, so sums never pick up rounding errors. */
export const MAX_CENTS = 100_000_000;

export function formatMoney(cents: number): string {
  const [whole, part] = (cents / 100).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return part === '00' ? `$${grouped}` : `$${grouped}.${part}`;
}

/** Reads `49.90`, `$49.9` or `1,200`; null if it isn't an amount above zero. */
export function parseMoney(input: string): number | null {
  const s = input.trim().replace(/^\$\s*/, '');
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s.replace(/,/g, '')) * 100);
  return cents > 0 && cents <= MAX_CENTS ? cents : null;
}
