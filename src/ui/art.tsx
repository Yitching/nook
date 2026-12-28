import { Platform } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import type { Urgency } from '../lib/expiry';
import { useTheme } from '../theme/ThemeProvider';

const FACE_INK = '#2B1B2E';

/** Hides decorative art from screen readers. react-native-svg hands props straight to the DOM on web, so web gets aria attributes. */
const HIDDEN: object =
  Platform.OS === 'web'
    ? { 'aria-hidden': true }
    : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };

function labelled(label: string): object {
  return Platform.OS === 'web' ? { role: 'img', 'aria-label': label } : { accessible: true, accessibilityLabel: label };
}

/** Nooky, the little house mascot. */
export function Mascot({
  size = 64,
  body,
  roof,
  cheek,
  label,
}: {
  size?: number;
  body?: string;
  roof?: string;
  cheek?: string;
  label?: string;
}) {
  const { theme } = useTheme();
  const m = theme.mascot;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      {...(label ? labelled(label) : HIDDEN)}
    >
      <Path d="M22 52 Q22 44 29 39 L45 26 Q50 22 55 26 L71 39 Q78 44 78 52 V76 Q78 86 68 86 H32 Q22 86 22 76 Z" fill={body ?? m.body} />
      <Path d="M26 44 L45 27 Q50 23 55 27 L74 44" fill="none" stroke={roof ?? m.roof} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={41} cy={60} r={4.2} fill={FACE_INK} />
      <Circle cx={59} cy={60} r={4.2} fill={FACE_INK} />
      <Circle cx={42.4} cy={58.6} r={1.3} fill="#FFFFFF" />
      <Circle cx={60.4} cy={58.6} r={1.3} fill="#FFFFFF" />
      <Ellipse cx={33} cy={68} rx={5} ry={3} fill={cheek ?? m.cheek} opacity={0.85} />
      <Ellipse cx={67} cy={68} rx={5} ry={3} fill={cheek ?? m.cheek} opacity={0.85} />
      <Path d="M45 67 Q50 72 55 67" fill="none" stroke={FACE_INK} strokeWidth={3} strokeLinecap="round" />
    </Svg>
  );
}

/** The minimal theme's doorway mark: an arched "n" with a light on inside. */
export function DoorwayMark({ size = 40, color = '#F7F3E8', light = '#E8A33D' }: { size?: number; color?: string; light?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" {...HIDDEN}>
      <Path d="M31 78 V48 a19 19 0 0 1 38 0 V78" fill="none" stroke={color} strokeWidth={12} strokeLinecap="round" />
      <Circle cx={50} cy={63} r={6.5} fill={light} />
    </Svg>
  );
}

const FOOD_COLORS = ['#8FD18F', '#FFE7A8', '#EEF3FA', '#FFD0A8', '#BFE3FF', '#F6EBDD', '#F2B35A', '#F9C7D6', '#D9C2F0'];

/** A stable, friendly colour for an item, picked from its name. */
export function foodColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return FOOD_COLORS[h % FOOD_COLORS.length];
}

/** Happy with time to spare, worried when close, panicking on the day. */
export function FoodFace({ urgency, color, size = 34 }: { urgency: Urgency; color: string; size?: number }) {
  const mouth =
    urgency === 'hot' ? 'M17.6 27.5 a2.4 3 0 1 0 4.8 0 a2.4 3 0 1 0 -4.8 0'
    : urgency === 'warm' ? 'M15 27 q2.5 -2 5 0 q2.5 2 5 0'
    : 'M15 25.5 q5 5 10 0';
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" {...HIDDEN}>
      <Circle cx={20} cy={21} r={17} fill={color} stroke={FACE_INK} strokeWidth={1.6} />
      <Circle cx={14.5} cy={19} r={2.2} fill={FACE_INK} />
      <Circle cx={25.5} cy={19} r={2.2} fill={FACE_INK} />
      <Path d={mouth} fill={urgency === 'hot' ? FACE_INK : 'none'} stroke={FACE_INK} strokeWidth={1.8} strokeLinecap="round" />
      {urgency === 'hot' ? <Path d="M33 8 q2.5 4 0 5.5 q-2.5 -1.5 0 -5.5z" fill="#6EC3FF" /> : null}
    </Svg>
  );
}

export const ICONS = {
  today: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  stock: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  lists: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  chores: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  home: 'M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  chevronDown: 'M6 9l6 6 6-6',
  chevronRight: 'M9 6l6 6-6 6',
  chevronLeft: 'M15 6l-6 6 6 6',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  lock: 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3',
  key: 'M4 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M11 12l9-9M17 6l3 3M15 8l2 2',
  palette: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z',
  copy: 'M9 9h12v12H9zM5 15V5a2 2 0 0 1 2-2h8',
  bin: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z',
  pencil: 'M4 20h4L19 9l-4-4L4 16z',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500',
  receipt: 'M5 3v18l2.5-1.5L10 21l2-1.5 2 1.5 2.5-1.5L19 21V3zM9 8h6M9 12h6',
  barcode: 'M4 6v12M8 6v12M11 6v12M15 6v12M17.5 6v12M20.5 6v12',
  cart: 'M3 4h2l2.4 11h11l2-8H6.2M9 20h.01M18 20h.01',
} as const;

export function Icon({ name, size = 22, color, strokeWidth = 2.2 }: { name: keyof typeof ICONS; size?: number; color?: string; strokeWidth?: number }) {
  const { theme } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...HIDDEN}>
      <Path d={ICONS[name]} fill="none" stroke={color ?? theme.colors.ink} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function StreakFlame({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...HIDDEN}>
      <Path d={ICONS.flame} fill="#FF7A1A" />
      <Path d="M12 13c2 2 3 3 3 5a3 3 0 0 1-6 0c0-1.5 1-2.5 3-5z" fill="#FFD23F" />
    </Svg>
  );
}

/** Marks whoever is top of the chore chart this month. */
export function Crown({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible accessibilityLabel="Top of the chore chart">
      <Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="#FFC93C" stroke="#1E1A16" strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  );
}
