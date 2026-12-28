import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { Platform } from 'react-native';

export const KITCHEN_WALL = '#FFCF5C';

const INK = '#2B1B2E';
const RED = '#F0563D';
const CREAM = '#FFF6E3';
const HIDDEN: object = Platform.OS === 'web' ? { 'aria-hidden': true } : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };

/** Nooky waving from a sunny kitchen. Fills its box, cropping the top first so Nooky always shows. */
export function KitchenScene({ width, height, centered = false }: { width: number; height: number; centered?: boolean }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 390 388" preserveAspectRatio={centered ? 'xMidYMid slice' : 'xMidYMax slice'} {...HIDDEN}>
      <Rect width={390} height={400} fill={KITCHEN_WALL} />
      <Circle cx={300} cy={120} r={150} fill="#FFDC85" />

      <Path d="M44 190V122a46 46 0 0 1 92 0V190Z" fill="#FFFFFF" />
      <Path d="M52 184V122a38 38 0 0 1 76 0V184Z" fill="#9ADCF2" />
      <Circle cx={106} cy={118} r={13} fill="#FFF3B8" />
      <Path d="M52 184v-22q20-18 40-6t36-4v32z" fill="#6CC08B" />
      <Path d="M90 84V184M52 134H128" stroke="#FFFFFF" strokeWidth={6} />
      <Rect x={34} y={186} width={112} height={12} rx={6} fill="#FFFFFF" />

      <Rect x={176} y={150} width={104} height={10} rx={5} fill="#C97B3C" />
      <Rect x={186} y={118} width={26} height={32} rx={6} fill={RED} />
      <Rect x={184} y={112} width={30} height={9} rx={4} fill="#FFFFFF" />
      <Rect x={218} y={126} width={22} height={24} rx={6} fill="#6CC08B" />
      <Rect x={216} y={120} width={26} height={8} rx={4} fill="#FFFFFF" />
      <Path d="M252 150v-16h18v16z" fill="#FFFFFF" />
      <Path d="M261 136q-14-6-12-22 14 4 12 22 0-18 14-22 2 18-14 22z" fill="#2F8F63" />

      <Rect y={330} width={390} height={70} fill="#E9A63A" />
      <Rect x={296} y={132} width={110} height={218} rx={22} fill="#FFF9EE" />
      <Path d="M296 212H406" stroke="#E6DCC8" strokeWidth={5} />
      <Rect x={308} y={164} width={8} height={30} rx={4} fill={RED} />
      <Rect x={308} y={226} width={8} height={44} rx={4} fill={RED} />
      <Path d="M334 234l36-3 4 42-36 3z" fill="#BFE6F5" />
      <Circle cx={352} cy={233} r={5} fill={RED} />

      <Ellipse cx={190} cy={350} rx={84} ry={10} fill="#8A5A10" opacity={0.25} />
      <G transform="translate(75.5 148.25) scale(2.25)">
        <Path d="M78 62Q92 58 93 44M22 64Q12 70 13 79" fill="none" stroke={CREAM} strokeWidth={8} strokeLinecap="round" />
        <Path d="M22 50L50 26L78 50V76Q78 87 67 87H33Q22 87 22 76Z" fill={CREAM} />
        <Path d="M68 40L78 50V76Q78 87 67 87H58Q69 84 68 72Z" fill="#000000" opacity={0.06} />
        <Path d="M62 22h9v14l-9-7z" fill={RED} />
        <Path d="M19 49L45 26Q50 22 55 26L81 49" fill="none" stroke={RED} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={41} cy={60} r={4.2} fill={INK} />
        <Circle cx={59} cy={60} r={4.2} fill={INK} />
        <Circle cx={42.4} cy={58.6} r={1.4} fill="#FFFFFF" />
        <Circle cx={60.4} cy={58.6} r={1.4} fill="#FFFFFF" />
        <Ellipse cx={32} cy={68} rx={5} ry={3.2} fill="#FF8A80" />
        <Ellipse cx={68} cy={68} rx={5} ry={3.2} fill="#FF8A80" />
        <Path d="M44.5 66.5Q50 72.5 55.5 66.500" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" />
      </G>
    </Svg>
  );
}
