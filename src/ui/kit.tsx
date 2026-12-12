import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import type { Theme } from '../theme/tokens';

type Variant = 'head' | 'body' | 'bold' | 'heavy';

export function Txt({
  variant = 'body',
  size = 15,
  color,
  style,
  ...rest
}: TextProps & { variant?: Variant; size?: number; color?: string }) {
  const { theme } = useTheme();
  const family =
    variant === 'head' ? theme.fonts.head
    : variant === 'heavy' ? theme.fonts.bodyHeavy
    : variant === 'bold' ? theme.fonts.bodyBold
    : theme.fonts.body;
  return (
    <Text
      {...rest}
      style={[
        { fontFamily: family, fontSize: size, color: color ?? theme.colors.ink, lineHeight: Math.round(size * (variant === 'head' ? 1.18 : 1.35)) },
        style,
      ]}
    />
  );
}

export function cardStyle(theme: Theme): ViewStyle {
  const s = theme.shape;
  return {
    backgroundColor: theme.colors.surface,
    borderRadius: s.radius,
    borderWidth: s.borderWidth,
    borderColor: theme.colors.line,
    ...(s.softShadow
      ? {
          shadowColor: s.softShadow.color,
          shadowOpacity: s.softShadow.opacity,
          shadowRadius: s.softShadow.radius,
          shadowOffset: { width: 0, height: s.softShadow.y },
          elevation: 3,
        }
      : null),
  };
}

/** A themed card. Sticker-style themes get a solid offset shadow behind it. */
export function Card({ children, style, innerStyle }: { children: ReactNode; style?: StyleProp<ViewStyle>; innerStyle?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  const hard = theme.shape.hardShadow;
  return (
    <View style={[hard ? { marginRight: hard.x, marginBottom: hard.y } : null, style]}>
      {hard ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute', top: hard.y, left: hard.x, right: -hard.x, bottom: -hard.y,
            backgroundColor: hard.color, borderRadius: theme.shape.radius,
          }}
        />
      ) : null}
      <View style={[cardStyle(theme), { overflow: 'hidden', flexGrow: 1 }, innerStyle]}>{children}</View>
    </View>
  );
}

export function Divider() {
  const { theme } = useTheme();
  return <View style={{ height: 1, backgroundColor: theme.colors.divider }} />;
}

export type Tone = 'hot' | 'warm' | 'ok' | 'soft' | 'none';

export function toneColors(theme: Theme, tone: Tone) {
  const c = theme.colors;
  switch (tone) {
    case 'hot': return { bg: c.hotBg, ink: c.hotInk };
    case 'warm': return { bg: c.warmBg, ink: c.warmInk };
    case 'ok': return { bg: c.okBg, ink: c.okInk };
    case 'soft': return { bg: c.soft, ink: c.ink };
    default: return { bg: c.track, ink: c.muted };
  }
}

export function Chip({ label, tone }: { label: string; tone: Tone }) {
  const { theme } = useTheme();
  const { bg, ink } = toneColors(theme, tone);
  return (
    <View style={{ backgroundColor: bg, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Txt variant="heavy" size={12} color={ink}>{label}</Txt>
    </View>
  );
}

export function Pill({ label, selected, onPress, compact }: { label: string; selected: boolean; onPress(): void; compact?: boolean }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const bw = Math.max(theme.shape.borderWidth, 1.5);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: 40,
        paddingHorizontal: compact ? 12 : 15,
        borderRadius: 20,
        justifyContent: 'center',
        backgroundColor: selected ? c.primary : c.surface,
        borderWidth: bw,
        borderColor: selected && theme.shape.borderWidth < 2 ? c.primary : c.line,
      }}
    >
      <Txt variant="heavy" size={compact ? 13 : 14} color={selected ? c.onPrimary : c.ink}>{label}</Txt>
    </Pressable>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange(v: boolean): void; label: string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      hitSlop={6}
      style={{
        width: 52, height: 32, borderRadius: 16, padding: 3,
        justifyContent: 'center',
        alignItems: value ? 'flex-end' : 'flex-start',
        backgroundColor: value ? c.primary : c.track,
        borderWidth: theme.shape.borderWidth >= 2 ? 2 : 0,
        borderColor: c.line,
      }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 1, shadowOffset: { width: 0, height: 1 }, elevation: 1 }} />
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  busy,
  disabled,
  style,
}: {
  label: string;
  onPress(): void;
  kind?: 'primary' | 'quiet' | 'danger';
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  if (kind !== 'primary') {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || busy} style={[{ minHeight: 44, justifyContent: 'center' }, style]}>
        <Txt variant="heavy" size={15} color={kind === 'danger' ? c.danger : c.link}>{label}</Txt>
      </Pressable>
    );
  }
  const hard = theme.shape.hardShadow;
  const sticker = theme.shape.borderWidth >= 2;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        {
          minHeight: 54,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 18,
          backgroundColor: c.primary,
          opacity: disabled ? 0.5 : 1,
          borderWidth: sticker ? theme.shape.borderWidth : 0,
          borderColor: c.line,
          transform: pressed && hard ? [{ translateX: 2 }, { translateY: 2 }] : undefined,
        },
        hard && sticker ? { shadowColor: hard.color, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: hard.x, height: hard.y }, elevation: 4 } : null,
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={c.onPrimary} /> : <Txt variant="heavy" size={16} color={c.onPrimary}>{label}</Txt>}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label?: string; style?: StyleProp<TextStyle> }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { label, style, ...rest } = props;
  const input = (
    <TextInput
      placeholderTextColor={c.muted}
      accessibilityLabel={label}
      {...rest}
      style={[
        {
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: 14,
          borderWidth: Math.max(theme.shape.borderWidth, 1.5),
          borderColor: c.line,
          backgroundColor: c.surface,
          color: c.ink,
          fontFamily: theme.fonts.bodyBold,
          fontSize: 16,
        },
        style,
      ]}
    />
  );
  if (!label) return input;
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="heavy" size={14}>{label}</Txt>
      {input}
    </View>
  );
}

export function Screen({ children, scroll = true, padBottom = 120 }: { children: ReactNode; scroll?: boolean; padBottom?: number }) {
  const { theme } = useTheme();
  const content = <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: padBottom, gap: 16 }}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{content}</ScrollView> : content}
    </SafeAreaView>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <Txt variant="head" size={18} accessibilityRole="header">{children}</Txt>
      {right}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Message({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 8, paddingVertical: 24, alignItems: 'center' }}>
      <Txt variant="head" size={20} style={{ textAlign: 'center' }}>{title}</Txt>
      {body ? <Txt size={14} color={theme.colors.muted} style={{ textAlign: 'center' }}>{body}</Txt> : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
});
