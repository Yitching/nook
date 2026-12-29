import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque';
import { Baloo2_700Bold } from '@expo-google-fonts/baloo-2';
import { DynaPuff_700Bold } from '@expo-google-fonts/dynapuff';
import { Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { Quicksand_500Medium, Quicksand_600SemiBold, Quicksand_700Bold } from '@expo-google-fonts/quicksand';
import { AtkinsonHyperlegible_400Regular } from '@expo-google-fonts/atkinson-hyperlegible/400Regular';
import { AtkinsonHyperlegible_700Bold } from '@expo-google-fonts/atkinson-hyperlegible/700Bold';
import { Lora_500Medium } from '@expo-google-fonts/lora/500Medium';
import { Lora_600SemiBold } from '@expo-google-fonts/lora/600SemiBold';
import { Lora_700Bold } from '@expo-google-fonts/lora/700Bold';
import { loadAsync } from 'expo-font';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNook } from '../data/NookProvider';
import { FONTS, type FontKey } from './fonts';
import { textScale } from './textSize';
import { resolveFun, THEMES, type Theme, type ThemeKey } from './tokens';

export const FONT_MAP = {
  BricolageGrotesque_700Bold,
  Baloo2_700Bold,
  DynaPuff_700Bold,
  Fredoka_700Bold,
  Inter_400Regular,
  Inter_600SemiBold,
  Inter_700Bold,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Quicksand_500Medium,
  Quicksand_600SemiBold,
  Quicksand_700Bold,
};

/** Only fetched by people who choose them, or look at the choices. */
const EXTRA_FONTS: Partial<Record<FontKey, Record<string, number>>> = {
  classic: { Lora_500Medium, Lora_600SemiBold, Lora_700Bold },
  easy: { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold },
};

/** Fetches the lettering for these choices. False until it's here. */
export function useLettering(...keys: (FontKey | null)[]): boolean {
  const wanted = keys.join();
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    const map: Record<string, number> = Object.assign({}, ...wanted.split(',').map((k) => EXTRA_FONTS[k as FontKey]));
    // Offline and never fetched: the theme's own stays.
    loadAsync(map).then(() => here && setReady(wanted), () => {});
    return () => {
      here = false;
    };
  }, [wanted]);
  return ready === wanted;
}

type ThemeValue = { theme: Theme; fun: boolean; /** How much bigger this person wants words. */ scale: number };

const ThemeContext = createContext<ThemeValue>({ theme: THEMES.minimal, fun: false, scale: 1 });

/** Follows the signed-in person's saved look; `override` previews another one. */
export function ThemeProvider({
  children,
  override,
}: {
  children: ReactNode;
  override?: { theme: ThemeKey; funExtras: boolean | null };
}) {
  const { profile } = useNook();
  const key = override?.theme ?? profile?.theme ?? 'minimal';
  const funExtras = override ? override.funExtras : profile?.funExtras;
  const font = profile?.font ?? null;
  const scale = textScale(profile?.textSize);
  const lettered = useLettering(font);
  const value = useMemo(() => {
    // The theme's own lettering stands in until the chosen one arrives.
    const theme = font && lettered ? { ...THEMES[key], fonts: FONTS[font].fonts } : THEMES[key];
    return { theme, fun: resolveFun(theme, funExtras), scale };
  }, [key, funExtras, font, lettered, scale]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}
