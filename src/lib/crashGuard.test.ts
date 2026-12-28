import { expect, test, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'web' }, Pressable: 'x', Text: 'x', View: 'x' }));

test('tells a page that couldn’t load from a real fault', async () => {
  const { isMissingPage } = await import('../ui/CrashGuard');
  for (const text of ['Loading module https://nook/_expo/static/js/web/add-bill-1.js failed.', 'Requiring unknown module "773".', "Unexpected token '<'", 'Failed to fetch dynamically imported module: x']) {
    expect(isMissingPage(new Error(text))).toBe(true);
  }
  expect(isMissingPage(new TypeError("Cannot read properties of null (reading 'title')"))).toBe(false);
});
