import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'nook-products';
const KEEP = 500;

/** EAN-8, UPC-A, EAN-13 and GTIN-14, with a check digit that adds up. */
export function isBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = [...code].reverse().map(Number);
  return digits.reduce((sum, d, i) => sum + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

async function remembered(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
  } catch {
    return {};
  }
}

/** Keeps what someone called a scanned product, on this device, for next time. */
export async function rememberProduct(code: string, name: string): Promise<void> {
  try {
    const { [code]: _old, ...rest } = await remembered();
    const entries = [...Object.entries(rest), [code, name.trim()]].slice(-KEEP);
    await AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Only a convenience: the item itself is already saved.
  }
}

export function productName(product: { product_name_en?: string; product_name?: string; brands?: string }): string | null {
  const name = (product.product_name_en || product.product_name || '').trim();
  if (!name) return null;
  const brand = (product.brands ?? '').split(',')[0].trim();
  return (brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name).slice(0, 80);
}

/**
 * A product's name from its barcode: what this device called it before, or
 * else Open Food Facts, a free public database. Only the barcode is sent.
 */
export async function findProduct(code: string): Promise<string | null> {
  const known = (await remembered())[code];
  if (known) return known;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_en,brands`;
    const response = await fetch(url, { signal: abort.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) return null;
    const body = await response.json();
    return body.product ? productName(body.product) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
