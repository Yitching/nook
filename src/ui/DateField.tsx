import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { addMonths, formatDay, formatMonthYear, monthGrid, parseUserDate, today, type DateOnly } from '../lib/dates';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Field, Txt } from './kit';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A date you can type, or pick from a calendar that opens underneath. */
export function DateField({ label, value, onChangeText, bad }: { label: string; value: string; onChangeText(text: string): void; bad: boolean }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(false);
  const picked = parseUserDate(value);
  const bw = Math.max(theme.shape.borderWidth, 1.5);
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="heavy" size={14}>{label}</Txt>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={`Like ${formatDay(addMonths(today(), 6))}`} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close calendar' : 'Open calendar'}
          aria-expanded={open}
          onPress={() => setOpen(!open)}
          style={{ width: 50, minHeight: 48, borderRadius: 14, borderWidth: bw, borderColor: c.line, alignItems: 'center', justifyContent: 'center', backgroundColor: open ? c.primary : c.surface }}
        >
          <Icon name="calendar" size={21} color={open ? c.onPrimary : c.ink} />
        </Pressable>
      </View>
      {bad ? <Txt variant="bold" size={13} color={c.danger}>{`Try a date like ${formatDay(today())}.`}</Txt> : null}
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
  const [shown, setShown] = useState(picked ?? now);
  const step = (months: number) => setShown((d) => addMonths(`${d.slice(0, 8)}01`, months));
  const arrow = (label: string, months: number, text: string) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={() => step(months)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
      <Txt variant="heavy" size={20} color={c.link}>{text}</Txt>
    </Pressable>
  );
  return (
    <View style={{ padding: 10, borderRadius: 18, borderWidth: Math.max(theme.shape.borderWidth, 1), borderColor: c.line, backgroundColor: c.surface, maxWidth: 420, width: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {arrow('Previous year', -12, '«')}
        {arrow('Previous month', -1, '‹')}
        <Txt variant="heavy" size={16} style={{ flex: 1, textAlign: 'center' }} accessibilityLiveRegion="polite">{formatMonthYear(shown)}</Txt>
        {arrow('Next month', 1, '›')}
        {arrow('Next year', 12, '»')}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS.map((d) => <Txt key={d} variant="bold" size={11} color={c.muted} style={{ flex: 1, textAlign: 'center', paddingVertical: 4 }}>{d}</Txt>)}
      </View>
      {monthGrid(shown).map((week, i) => (
        <View key={i} style={{ flexDirection: 'row' }}>
          {week.map((d, j) => {
            if (!d) return <View key={j} style={{ flex: 1 }} />;
            const on = d === picked;
            return (
              <Pressable key={d} accessibilityRole="button" accessibilityLabel={formatDay(d)} aria-pressed={on} onPress={() => onPick(d)} style={{ flex: 1, height: 42, alignItems: 'center', justifyContent: 'center' }}>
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
