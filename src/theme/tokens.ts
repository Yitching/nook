export const THEME_KEYS = ['minimal', 'sunny', 'soda', 'bubblegum', 'matcha', 'midnight'] as const;
export type ThemeKey = (typeof THEME_KEYS)[number];

export type Theme = {
  key: ThemeKey;
  name: string;
  tagline: string;
  dark: boolean;
  /** Whether fun extras (mascot, food faces, streaks, points) are on by default. */
  funByDefault: boolean;
  colors: {
    bg: string;
    surface: string;
    ink: string;
    muted: string;
    line: string;
    /** Borders of things you type in or tap: 3:1 against `bg` and `surface`. */
    control: string;
    divider: string;
    primary: string;
    /** Text and icons drawn on top of `primary`. */
    onPrimary: string;
    /** `primary` dark enough to use as text on `bg` and `surface`. */
    link: string;
    soft: string;
    track: string;
    hotBg: string;
    hotInk: string;
    warmBg: string;
    warmInk: string;
    okBg: string;
    okInk: string;
    danger: string;
    iconTile: string;
  };
  fonts: {
    head: string;
    body: string;
    bodyBold: string;
    bodyHeavy: string;
  };
  shape: {
    radius: number;
    borderWidth: number;
    /** Offset "sticker" shadow, or none. */
    hardShadow: { x: number; y: number; color: string } | null;
    /** Soft drop shadow, or none. */
    softShadow: { color: string; opacity: number; radius: number; y: number } | null;
  };
  mascot: { body: string; roof: string; cheek: string };
};

export const THEMES: Record<ThemeKey, Theme> = {
  minimal: {
    key: 'minimal',
    name: 'Minimal',
    tagline: 'Calm and simple. No mascot.',
    dark: false,
    funByDefault: false,
    colors: {
      bg: '#F6F5F0', surface: '#FFFFFF', ink: '#1C2B24', muted: '#5B6660', line: '#E4E2DA', control: '#828B86',
      divider: '#EFEDE6', primary: '#2F6B4F', onPrimary: '#FFFFFF', link: '#2F6B4F', soft: '#E3EEE7',
      track: '#E9E7E0', hotBg: '#F9E1DC', hotInk: '#A3321F', warmBg: '#FBEFD9', warmInk: '#8A5A10',
      okBg: '#E3EEE7', okInk: '#2F6B4F', danger: '#A3321F', iconTile: '#2F6B4F',
    },
    fonts: {
      head: 'BricolageGrotesque_700Bold', body: 'Inter_400Regular',
      bodyBold: 'Inter_600SemiBold', bodyHeavy: 'Inter_700Bold',
    },
    shape: { radius: 16, borderWidth: 1, hardShadow: null, softShadow: null },
    mascot: { body: '#CFE3D6', roof: '#2F6B4F', cheek: '#E8A33D' },
  },
  sunny: {
    key: 'sunny',
    name: 'Sunny Side',
    tagline: 'Loud, cheerful, bold outlines.',
    dark: false,
    funByDefault: true,
    colors: {
      bg: '#FFF4D2', surface: '#FFFFFF', ink: '#1E1A16', muted: '#554B40', line: '#1E1A16', control: '#1E1A16',
      divider: 'rgba(30,26,22,0.14)', primary: '#FF6B2C', onPrimary: '#1E1A16', link: '#B43A08',
      soft: '#FFD86B', track: '#FFE7A3', hotBg: '#FF9C92', hotInk: '#1E1A16', warmBg: '#FFD25E',
      warmInk: '#1E1A16', okBg: '#AEE8BD', okInk: '#1E1A16', danger: '#B42318', iconTile: '#FF6B2C',
    },
    fonts: {
      head: 'DynaPuff_700Bold', body: 'Nunito_600SemiBold',
      bodyBold: 'Nunito_700Bold', bodyHeavy: 'Nunito_800ExtraBold',
    },
    shape: { radius: 18, borderWidth: 2.5, hardShadow: { x: 4, y: 4, color: '#1E1A16' }, softShadow: null },
    mascot: { body: '#FFC93C', roof: '#FF6B2C', cheek: '#FF8A80' },
  },
  soda: {
    key: 'soda',
    name: 'Soda Pop',
    tagline: 'Fizzy blues with coral pops.',
    dark: false,
    funByDefault: true,
    colors: {
      bg: '#E8F6FF', surface: '#FFFFFF', ink: '#12304A', muted: '#46627A', line: '#CBE6F7', control: '#768B9D',
      divider: '#E2F2FD', primary: '#1572C8', onPrimary: '#FFFFFF', link: '#1268B8', soft: '#D2ECFF',
      track: '#D9EEFC', hotBg: '#FFE0D8', hotInk: '#A8361B', warmBg: '#FFF0C2', warmInk: '#755200',
      okBg: '#D7F5E3', okInk: '#1B6640', danger: '#A8361B', iconTile: '#1572C8',
    },
    fonts: {
      head: 'Baloo2_700Bold', body: 'Quicksand_500Medium',
      bodyBold: 'Quicksand_600SemiBold', bodyHeavy: 'Quicksand_700Bold',
    },
    shape: { radius: 20, borderWidth: 0, hardShadow: { x: 0, y: 6, color: '#CBE6F7' }, softShadow: null },
    mascot: { body: '#7CC6FF', roof: '#FF7A59', cheek: '#FF9E85' },
  },
  bubblegum: {
    key: 'bubblegum',
    name: 'Bubblegum',
    tagline: 'Sweet and squishy pinks.',
    dark: false,
    funByDefault: true,
    colors: {
      bg: '#FFF0F6', surface: '#FFFFFF', ink: '#3A1F3D', muted: '#76567A', line: '#F6D3E4', control: '#977F9A',
      divider: '#F9E3EE', primary: '#D63677', onPrimary: '#FFFFFF', link: '#C42A69', soft: '#FFDCEA',
      track: '#FBE3EE', hotBg: '#FFD6D6', hotInk: '#A8213A', warmBg: '#FFE9C7', warmInk: '#844600',
      okBg: '#DDF5E6', okInk: '#1E6A3D', danger: '#A8213A', iconTile: '#FF8FB8',
    },
    fonts: {
      head: 'Fredoka_700Bold', body: 'Nunito_600SemiBold',
      bodyBold: 'Nunito_700Bold', bodyHeavy: 'Nunito_800ExtraBold',
    },
    shape: { radius: 24, borderWidth: 2, hardShadow: { x: 0, y: 5, color: '#F6D3E4' }, softShadow: null },
    mascot: { body: '#FF9CC2', roof: '#D63677', cheek: '#FF5C93' },
  },
  matcha: {
    key: 'matcha',
    name: 'Matcha Mochi',
    tagline: 'Calm greens, a pop of sakura.',
    dark: false,
    funByDefault: true,
    colors: {
      bg: '#F3F6EA', surface: '#FFFFFF', ink: '#26331F', muted: '#56634B', line: '#DCE6C8', control: '#828C7A',
      divider: '#E8EFDA', primary: '#4E7D31', onPrimary: '#FFFFFF', link: '#46722B', soft: '#E2EDD0',
      track: '#E8EFDA', hotBg: '#FBDADA', hotInk: '#9E2B35', warmBg: '#FBEBC8', warmInk: '#7A4F06',
      okBg: '#F9DDE3', okInk: '#8C2E45', danger: '#9E2B35', iconTile: '#4E7D31',
    },
    fonts: {
      head: 'Baloo2_700Bold', body: 'Nunito_600SemiBold',
      bodyBold: 'Nunito_700Bold', bodyHeavy: 'Nunito_800ExtraBold',
    },
    shape: {
      radius: 28, borderWidth: 0, hardShadow: null,
      softShadow: { color: '#4E7D31', opacity: 0.12, radius: 14, y: 4 },
    },
    mascot: { body: '#CFE3B0', roof: '#4E7D31', cheek: '#F2A7B5' },
  },
  midnight: {
    key: 'midnight',
    name: 'Midnight Snack',
    tagline: 'Cozy dark mode for fridge raids.',
    dark: true,
    funByDefault: true,
    colors: {
      bg: '#1B1830', surface: '#2A2547', ink: '#F4F0FF', muted: '#BDB5DE', line: '#3B3560', control: '#797399',
      divider: '#3B3560', primary: '#9B7BFF', onPrimary: '#1B1830', link: '#C6B4FF', soft: '#342C5E',
      track: '#3B3560', hotBg: '#5A2240', hotInk: '#FFB3CF', warmBg: '#4A3719', warmInk: '#FFCF85',
      okBg: '#1C4741', okInk: '#86F2D8', danger: '#FFB3CF', iconTile: '#2A2547',
    },
    fonts: {
      head: 'Fredoka_700Bold', body: 'Quicksand_500Medium',
      bodyBold: 'Quicksand_600SemiBold', bodyHeavy: 'Quicksand_700Bold',
    },
    shape: {
      radius: 22, borderWidth: 1, hardShadow: null,
      softShadow: { color: '#000000', opacity: 0.25, radius: 24, y: 8 },
    },
    mascot: { body: '#A98CFF', roof: '#5EE6C8', cheek: '#FF9BC0' },
  },
};

export function isThemeKey(value: unknown): value is ThemeKey {
  return typeof value === 'string' && (THEME_KEYS as readonly string[]).includes(value);
}

/** A person's fun-extras setting wins; with none saved, follow the theme. */
export function resolveFun(theme: Theme, funExtras: boolean | null | undefined): boolean {
  return funExtras ?? theme.funByDefault;
}
