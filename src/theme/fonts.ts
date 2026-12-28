import type { Theme } from './tokens';

/** Lettering a person can choose instead of their theme's own. The rules list these too. */
export const FONT_KEYS = ['clean', 'classic', 'easy', 'rounded'] as const;
export type FontKey = (typeof FONT_KEYS)[number];

export const FONTS: Record<FontKey, { name: string; about: string; fonts: Theme['fonts'] }> = {
  clean: {
    name: 'Clean', about: 'Plain and modern.',
    fonts: { head: 'Inter_700Bold', body: 'Inter_400Regular', bodyBold: 'Inter_600SemiBold', bodyHeavy: 'Inter_700Bold' },
  },
  classic: {
    name: 'Classic', about: 'Like a book or newspaper.',
    fonts: { head: 'Lora_700Bold', body: 'Lora_500Medium', bodyBold: 'Lora_600SemiBold', bodyHeavy: 'Lora_700Bold' },
  },
  easy: {
    name: 'Easy to read', about: 'Letters that are hard to mix up.',
    fonts: { head: 'AtkinsonHyperlegible_700Bold', body: 'AtkinsonHyperlegible_400Regular', bodyBold: 'AtkinsonHyperlegible_700Bold', bodyHeavy: 'AtkinsonHyperlegible_700Bold' },
  },
  rounded: {
    name: 'Rounded', about: 'Soft and friendly.',
    fonts: { head: 'Nunito_800ExtraBold', body: 'Nunito_600SemiBold', bodyBold: 'Nunito_700Bold', bodyHeavy: 'Nunito_800ExtraBold' },
  },
};

export function isFontKey(value: unknown): value is FontKey {
  return typeof value === 'string' && (FONT_KEYS as readonly string[]).includes(value);
}
