import { useId, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { scaled } from '../theme/textSize';
import { Icon } from './art';
import type { Theme } from '../theme/tokens';

type Variant = 'head' | 'body' | 'bold' | 'heavy';

export function Txt({
  variant = 'body',
  size = 15,
  color,
  fixed,
  style,
  ...rest
}: TextProps & { variant?: Variant; size?: number; color?: string; /** Stays this size, for a letter or number drawn inside a shape. */ fixed?: boolean }) {
  const { theme, scale } = useTheme();
  const px = fixed ? size : scaled(size, scale);
  const family =
    variant === 'head' ? theme.fonts.head
    : variant === 'heavy' ? theme.fonts.bodyHeavy
    : variant === 'bold' ? theme.fonts.bodyBold
    : theme.fonts.body;
  return (
    <Text
      {...rest}
      style={[
        { fontFamily: family, fontSize: px, color: color ?? theme.colors.ink, lineHeight: Math.round(px * (variant === 'head' ? 1.18 : 1.35)) },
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
    <View style={{ backgroundColor: bg, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Txt variant="heavy" size={13} color={ink}>{label}</Txt>
    </View>
  );
}

/** A choice when `selected` is given; otherwise a small button. */
export function Pill({ label, name, selected, onPress, compact }: { label: string; name?: string; selected?: boolean; onPress(): void; compact?: boolean }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const bw = Math.max(theme.shape.borderWidth, 1.5);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      aria-pressed={selected}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: compact ? 11 : 15,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? c.primary : c.surface,
        borderWidth: bw,
        borderColor: selected && theme.shape.borderWidth < 2 ? c.primary : c.control,
      }}
    >
      <Txt variant="heavy" size={compact ? 14 : 15} color={selected ? c.onPrimary : c.ink}>{label}</Txt>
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
      aria-checked={value}
      onPress={() => onChange(!value)}
      style={{ minHeight: 48, minWidth: 56, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          width: 52, height: 32, borderRadius: 16, padding: theme.shape.borderWidth >= 2 ? 2 : 3,
          justifyContent: 'center',
          alignItems: value ? 'flex-end' : 'flex-start',
          backgroundColor: value ? c.primary : c.control,
          borderWidth: theme.shape.borderWidth >= 2 ? 2 : 0,
          borderColor: c.line,
        }}
      >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 1, shadowOffset: { width: 0, height: 1 }, elevation: 1 }} />
      </View>
    </Pressable>
  );
}

export function Button({
  label, name,
  onPress,
  kind = 'primary',
  busy,
  disabled,
  style,
}: {
  label: string;
  /** What a screen reader says, when the label alone isn't enough. */
  name?: string;
  onPress(): void;
  /** `soft` is a second choice; `danger` is red text; `dangerSolid` is a red button. */
  kind?: 'primary' | 'soft' | 'quiet' | 'danger' | 'dangerSolid';
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  if (kind === 'quiet' || kind === 'danger') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} disabled={disabled || busy} style={[{ minHeight: 48, minWidth: 48, justifyContent: 'center' }, style]}>
        <Txt variant="heavy" size={16} color={kind === 'danger' ? c.danger : c.link}>{label}</Txt>
      </Pressable>
    );
  }
  const hard = theme.shape.hardShadow;
  const sticker = theme.shape.borderWidth >= 2;
  const [bg, ink] = kind === 'soft' ? [c.soft, c.ink] : kind === 'dangerSolid' ? [c.danger, c.surface] : [c.primary, c.onPrimary];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        {
          minHeight: 54,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 18,
          paddingVertical: 8,
          backgroundColor: bg,
          opacity: disabled ? 0.5 : 1,
          borderWidth: sticker ? theme.shape.borderWidth : 0,
          borderColor: c.line,
          transform: pressed && hard ? [{ translateX: 2 }, { translateY: 2 }] : undefined,
        },
        hard && sticker ? { shadowColor: hard.color, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: hard.x, height: hard.y }, elevation: 4 } : null,
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={ink} accessibilityLabel={label} /> : <Txt variant="heavy" size={16} color={ink} style={{ textAlign: 'center' }}>{label}</Txt>}
    </Pressable>
  );
}

/** Something to type in. `error` shows underneath and is read out with it. */
export function Field(props: TextInputProps & { label?: string; error?: string | null; style?: StyleProp<TextStyle>; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const { theme, scale } = useTheme();
  const c = theme.colors;
  const { label, error, style, ...rest } = props;
  const errorId = useId();
  const input = (
    <TextInput
      placeholderTextColor={c.muted}
      accessibilityLabel={label}
      {...rest}
      {...(error ? { 'aria-invalid': true, 'aria-describedby': errorId } : null)}
      style={[
        {
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: 14,
          borderWidth: Math.max(theme.shape.borderWidth, 1.5),
          borderColor: error ? c.danger : c.control,
          backgroundColor: c.surface,
          color: c.ink,
          fontFamily: theme.fonts.bodyBold,
          fontSize: scaled(16, scale),
          ...(rest.multiline ? { paddingTop: 12, paddingBottom: 12, minHeight: 84 } : null),
        },
        style,
      ]}
    />
  );
  // Always wrapped, so an error coming or going doesn't replace the box you're typing in.
  return (
    <View style={{ gap: 6 }}>
      {label ? <Txt variant="heavy" size={15}>{label}</Txt> : null}
      {input}
      {error ? <Txt nativeID={errorId} variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
    </View>
  );
}

export function Screen({ children, scroll = true, padBottom = 96 }: { children: ReactNode; scroll?: boolean; padBottom?: number }) {
  const { theme } = useTheme();
  const content = <View role="main" style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: padBottom, gap: 16 }}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{content}</ScrollView> : content}
    </SafeAreaView>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  // A long heading may take two lines. When even that's too tight, what's on the right goes underneath.
  const long = typeof children === 'string' && children.length > 12;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: right ? 44 : undefined }}>
      <Txt variant="head" size={19} accessibilityRole="header" aria-level={2} style={{ flexGrow: 1, flexShrink: 1, flexBasis: long ? 160 : 'auto' }}>{children}</Txt>
      {right}
    </View>
  );
}

/** Adds to the section it's beside, and says what it adds. */
export function AddPill({ label, name, onPress }: { label: string; name?: string; onPress(): void }) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name ?? label}
      onPress={onPress}
      style={{ minHeight: 44, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 11, paddingRight: 15, borderRadius: 22, backgroundColor: c.primary, borderWidth: theme.shape.borderWidth >= 2 ? theme.shape.borderWidth : 0, borderColor: c.line }}
    >
      <Icon name="plus" size={16} color={c.onPrimary} strokeWidth={3} />
      <Txt variant="heavy" size={14} color={c.onPrimary}>{label}</Txt>
    </Pressable>
  );
}

/** A small text button at the end of a heading, big enough to tap. */
export function TextAction({ label, name, onPress }: { label: string; name?: string; onPress(): void }) {
  const { theme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} style={{ minHeight: 44, minWidth: 48, paddingHorizontal: 10, marginRight: -10, alignItems: 'flex-end', justifyContent: 'center' }}>
      <Txt variant="heavy" size={15} color={theme.colors.link}>{label}</Txt>
    </Pressable>
  );
}

/** A bar under a list for adding to it. It never covers what's in the list. */
export function AddBar({ label, busy, bottom = 6, onPress }: { label: string; busy?: boolean; bottom?: number; onPress(): void }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <View style={{ backgroundColor: theme.colors.bg, paddingHorizontal: 20, paddingTop: 8, paddingBottom: bottom + insets.bottom }}>
      <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}><Button label={label} busy={busy} onPress={onPress} style={height < 700 ? { minHeight: 48 } : null} /></View>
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
