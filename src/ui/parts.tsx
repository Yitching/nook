import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { StockRow } from '../data/derive';
import { addDays, formatDay, today } from '../lib/dates';
import { useNook } from '../data/NookProvider';
import { useTheme } from '../theme/ThemeProvider';
import { FoodFace, foodColor, Icon, Mascot, StreakFlame } from './art';
import { cardStyle, Chip, Row, Txt, type Tone } from './kit';

export function HomeSwitcherPill() {
  const { activeHome } = useNook();
  const { theme, fun } = useTheme();
  const c = theme.colors;
  return (
    <Link href="/homes" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${activeHome?.name ?? 'Home'}. Switch home`}
        style={StyleSheet.flatten([cardStyle(theme), { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 22, flexShrink: 1, paddingLeft: 6, paddingRight: 14, alignSelf: 'flex-start' }])}
      >
        {fun ? (
          <View style={{ flexShrink: 0 }}><Mascot size={34} /></View>
        ) : (
          <View style={{ width: 6 }} />
        )}
        <Txt variant="heavy" size={15} numberOfLines={1} style={{ maxWidth: 220, flexShrink: 1 }}>{activeHome?.name ?? 'Home'}</Txt>
        <View style={{ flexShrink: 0 }}><Icon name="chevronDown" size={16} color={c.muted} strokeWidth={2.4} /></View>
      </Pressable>
    </Link>
  );
}

/** At the top of every tab: the home's people and settings. */
export function HomeButton() {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <Link href="/home" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Home: members, invites and settings"
        style={StyleSheet.flatten([cardStyle(theme), { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 22, paddingLeft: 12, paddingRight: 14, flexShrink: 0 }])}
      >
        <Icon name="home" size={18} color={c.link} />
        <Txt variant="heavy" size={15}>Home</Txt>
      </Pressable>
    </Link>
  );
}

/** The top of a tab: its name, and the way to Home. */
export function TabTitle({ children, size = 32 }: { children: ReactNode; size?: number }) {
  // On a page zoomed right in, the button goes above the title.
  const narrow = useWindowDimensions().width < 250;
  return (
    <View style={{ flexDirection: narrow ? 'column-reverse' : 'row', alignItems: narrow ? 'flex-start' : 'center', justifyContent: 'space-between', gap: 8 }}>
      <Txt variant="head" size={size} accessibilityRole="header" style={{ flexShrink: 1 }}>{children}</Txt>
      <HomeButton />
    </View>
  );
}

/** Under a tab's title: which home this is, and a way to switch. */
export function HomeLine({ detail }: { detail: string }) {
  const { activeHome } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <Link href="/homes" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={`${activeHome?.name}, ${detail}. Switch home`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%', alignSelf: 'flex-start' }}>
        {/* A long name is cut short here, never the detail. The list of homes has it in full. */}
        <Txt variant="heavy" size={15} color={c.muted} numberOfLines={1} style={{ flexShrink: 1 }}>{activeHome?.name}</Txt>
        <Txt variant="heavy" size={15} color={c.muted} style={{ flexShrink: 0 }}>{`· ${detail}`}</Txt>
        <View style={{ flexShrink: 0 }}><Icon name="chevronDown" size={16} color={c.muted} strokeWidth={2.4} /></View>
      </Pressable>
    </Link>
  );
}

export function StreakBadge({ days }: { days: number }) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <View
      accessible
      accessibilityLabel={`${days}-day streak`}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 4, height: 40, paddingHorizontal: 12, borderRadius: 20,
        backgroundColor: c.warmBg, borderWidth: theme.shape.borderWidth, borderColor: c.line,
      }}
    >
      <StreakFlame />
      <Txt variant="heavy" size={15} color={c.warmInk}>{days}</Txt>
    </View>
  );
}

export function Avatar({ name, index, size = 34 }: { name: string; index: number; size?: number }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const palette = [
    { bg: c.primary, ink: c.onPrimary },
    { bg: c.warmBg, ink: c.warmInk },
    { bg: c.okBg, ink: c.okInk },
    { bg: c.soft, ink: c.ink },
  ];
  const { bg, ink } = palette[index % palette.length];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center',
        borderWidth: theme.shape.borderWidth >= 2 ? 2 : 0, borderColor: c.line,
      }}
    >
      <Txt fixed variant="heavy" size={Math.round(size * 0.38)} color={ink}>{name.slice(0, 1).toUpperCase()}</Txt>
    </View>
  );
}

export function urgencyTone(row: Pick<StockRow, 'urgency'>): Tone {
  return row.urgency === 'none' ? 'none' : row.urgency;
}

export function describeItem(row: StockRow): string {
  const parts: string[] = [];
  if (row.location) parts.push(row.location.name);
  const i = row.item;
  if (i.openedOn) parts.push(`opened ${i.openedOn > addDays(today(), -180) ? formatDay(i.openedOn).replace(/ \d{4}$/, '') : formatDay(i.openedOn)}`);
  else if (i.daysGoodAfterOpening && !i.expiryDate) parts.push('not opened');
  return parts.join(' · ') || 'No location';
}

export function ItemRow({ row, onPress }: { row: StockRow; onPress?: () => void }) {
  const { theme, fun } = useTheme();
  const priv = row.item.visibility === 'private';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${row.item.name}${row.item.quantity ? ` ${row.item.quantity}` : ''}${priv ? ', only you can see this' : ''}, ${describeItem(row)}, ${row.label}`}
      accessibilityHint="Mark as used or binned, or edit"
    >
      <Row style={{ flexWrap: 'wrap' }}>
        {fun ? <FoodFace urgency={row.urgency} color={foodColor(row.item.name)} /> : null}
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 90, gap: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Txt variant="heavy" size={16} style={{ flexShrink: 1 }}>{row.item.name}{row.item.quantity ? <Txt size={15} color={theme.colors.muted}>{`  ${row.item.quantity}`}</Txt> : null}</Txt>
            {priv ? <Icon name="lock" size={14} color={theme.colors.muted} /> : null}
          </View>
          <Txt variant="bold" size={14} color={theme.colors.muted}>{describeItem(row)}</Txt>
        </View>
        <Chip label={row.label} tone={urgencyTone(row)} />
      </Row>
    </Pressable>
  );
}
