import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { addDays, addMonths, formatDay, formatMonthYear, formatShortDay, monthGrid, parseUserDate, today, type DateOnly } from '../lib/dates';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Field, Pill, Txt } from './kit';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Days from today that are worth a button for food. */
export const FOOD_DATES = [
  { label: '3 days', days: 3 },
  { label: '5 days', days: 5 },
  { label: '1 week', days: 7 },
  { label: '1 month', days: 30 },
];

/**
 * A date you can type, pick from a calendar that opens underneath, or choose
 * with a `quick` button. `past` is for things that have already happened.
 */
export function DateField({ label, value, onChangeText, bad, past = false, quick, note, problem, fieldRef }: {
  label: string;
  value: string;
  onChangeText(text: string): void;
  bad: boolean;
  past?: boolean;
  quick?: { label: string; days: number }[];
  /** Something to point out about the date that was read. */
  note?: string | null;
  /** Why it can't be saved like this. */
  problem?: string | null;
  fieldRef?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(false);
  const picked = parseUserDate(value, { past });
  const bw = Math.max(theme.shape.borderWidth, 1.5);
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="heavy" size={15}>{label}</Txt>
      {quick ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {quick.map((q) => {
            const day = addDays(today(), q.days);
            const on = picked === day;
            return <Pill key={q.days} compact label={q.label} selected={on} onPress={() => onChangeText(on ? '' : formatDay(day))} />;
          })}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field ref={fieldRef} accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={past ? 'Like yesterday, or 2 Jan' : 'Like 2 Jan, or 5 days'} error={bad ? `Try ${formatShortDay(today()).slice(4)}, or ${past ? '“yesterday”' : '“5 days”'}.` : problem} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close calendar' : 'Open calendar'}
          aria-expanded={open}
          onPress={() => setOpen(!open)}
          style={{ width: 50, height: 48, borderRadius: 14, borderWidth: bw, borderColor: c.control, alignItems: 'center', justifyContent: 'center', backgroundColor: open ? c.primary : c.surface }}
        >
          <Icon name="calendar" size={21} color={open ? c.onPrimary : c.ink} />
        </Pressable>
      </View>
      {!bad && picked && (note || formatDay(picked) !== value.trim()) ? (
        <Txt variant="bold" size={14} color={note ? c.danger : c.muted} accessibilityLiveRegion="polite">{note ?? `${formatShortDay(picked)} ${picked.slice(0, 4)}`}</Txt>
      ) : null}
      {open ? (
        <Calendar
          picked={picked}
          onPick={(d) => {
            onChangeText(formatDay(d));
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

function Calendar({ picked, onPick }: { picked: DateOnly | null; onPick(d: DateOnly): void }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const now = today();
  const box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS === 'web') (box.current as unknown as HTMLElement | null)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);
  const [shown, setShown] = useState(picked ?? now);
  const step = (months: number) => setShown((d) => addMonths(`${d.slice(0, 8)}01`, months));
  const arrow = (label: string, months: number, text: string) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={() => step(months)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
      <Txt variant="heavy" size={20} color={c.link}>{text}</Txt>
    </Pressable>
  );
  return (
    <View ref={box} style={{ padding: 10, borderRadius: 18, borderWidth: Math.max(theme.shape.borderWidth, 1), borderColor: c.line, backgroundColor: c.surface, maxWidth: 420, width: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {arrow('Previous year', -12, '«')}
        {arrow('Previous month', -1, '‹')}
        <Txt variant="heavy" size={16} style={{ flex: 1, textAlign: 'center' }} accessibilityLiveRegion="polite">{formatMonthYear(shown)}</Txt>
        {arrow('Next month', 1, '›')}
        {arrow('Next year', 12, '»')}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS.map((d) => <Txt key={d} variant="bold" size={13} color={c.muted} style={{ flex: 1, textAlign: 'center', paddingVertical: 4 }}>{d}</Txt>)}
      </View>
      {monthGrid(shown).map((week, i) => (
        <View key={i} style={{ flexDirection: 'row' }}>
          {week.map((d, j) => {
            if (!d) return <View key={j} style={{ flex: 1 }} />;
            const on = d === picked;
            return (
              <Pressable key={d} accessibilityRole="button" accessibilityLabel={formatDay(d)} aria-pressed={on} onPress={() => onPick(d)} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primary : 'transparent', borderWidth: d === now && !on ? 1.5 : 0, borderColor: c.primary }}>
                  <Txt variant="bold" size={15} color={on ? c.onPrimary : c.ink}>{Number(d.slice(8))}</Txt>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
