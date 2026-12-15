import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { UpkeepKind } from '../data/types';
import { addMonths, formatDay, parseUserDate, today } from '../lib/dates';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../ui/art';
import { Button, Field, Pill, Screen, Txt } from '../ui/kit';

const REPEATS = [
  { label: 'Once', months: null },
  { label: 'Every month', months: 1 },
  { label: 'Every 3 months', months: 3 },
  { label: 'Every 6 months', months: 6 },
  { label: 'Every year', months: 12 },
];

export default function AddUpkeepScreen() {
  const { activeHome, act } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const [kind, setKind] = useState<UpkeepKind>('task');
  const [title, setTitle] = useState('');
  const [repeat, setRepeat] = useState<number | null>(3);
  const [dateText, setDateText] = useState(formatDay(today()));
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const date = parseUserDate(dateText);
  const warranty = kind === 'warranty';

  const switchKind = (next: UpkeepKind) => {
    setKind(next);
    // Warranties usually run a year or more from today; jobs are often due now.
    setDateText(formatDay(next === 'warranty' ? addMonths(today(), 12) : today()));
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await act((b) =>
        b.addUpkeep(activeHome!.id, { title, kind, repeatEveryMonths: warranty ? null : repeat, nextDue: date, notes: notes || null }),
      );
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };

  return (
    <Screen padBottom={40}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={() => router.back()}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: Math.max(theme.shape.borderWidth, 1), borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={18} strokeWidth={2.4} />
        </Pressable>
        <Txt variant="head" size={24} accessibilityRole="header">Add upkeep</Txt>
        <View style={{ width: 44 }} />
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pill label="A job to repeat" selected={!warranty} onPress={() => switchKind('task')} />
        <Pill label="A warranty" selected={warranty} onPress={() => switchKind('warranty')} />
      </View>

      <Field
        label={warranty ? 'What’s under warranty?' : 'What needs doing?'}
        value={title}
        onChangeText={setTitle}
        placeholder={warranty ? 'Fridge' : 'Service the aircon'}
        maxLength={80}
        autoFocus
      />

      {!warranty ? (
        <View style={{ gap: 8 }}>
          <Txt variant="heavy" size={14}>How often</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REPEATS.map((r) => (
              <Pill key={r.label} compact label={r.label} selected={repeat === r.months} onPress={() => setRepeat(r.months)} />
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ gap: 4 }}>
        <Field label={warranty ? 'Warranty ends' : 'Next due'} value={dateText} onChangeText={setDateText} placeholder="30 Jun 2027" />
        {dateText.trim() && !date ? (
          <Txt size={13} color={c.danger}>Try a date like 30 Jun 2027.</Txt>
        ) : (
          <Txt size={13} color={c.muted}>
            {warranty ? 'nook reminds you a month before it ends.' : 'It shows on Today two weeks before it’s due.'}
          </Txt>
        )}
      </View>

      <Field
        label="Notes (optional)"
        value={notes}
        onChangeText={setNotes}
        placeholder={warranty ? 'Receipt is in the kitchen drawer' : 'The filter model is in the manual'}
        maxLength={500}
        multiline
      />

      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
      <Button label={warranty ? 'Add warranty' : 'Add job'} busy={busy} disabled={!title.trim() || !date} onPress={save} />
    </Screen>
  );
}
