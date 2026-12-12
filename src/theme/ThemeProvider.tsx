import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque';
import { Baloo2_700Bold } from '@expo-google-fonts/baloo-2';
import { DynaPuff_700Bold } from '@expo-google-fonts/dynapuff';
import { Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { Quicksand_500Medium, Quicksand_600SemiBold, Quicksand_700Bold } from '@expo-google-fonts/quicksand';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useNook } from '../data/NookProvider';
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

type ThemeValue = { theme: Theme; fun: boolean };

const ThemeContext = createContext<ThemeValue>({ theme: THEMES.minimal, fun: false });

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
  const value = useMemo(() => {
    const theme = THEMES[key];
    return { theme, fun: resolveFun(theme, funExtras) };
  }, [key, funExtras]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}
