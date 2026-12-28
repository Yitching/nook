import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { UpkeepKind } from '../data/types';
import { addMonths, formatDay, parseUserDate, today } from '../lib/dates';
import { UPKEEP_REPEAT } from '../lib/repeat';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../ui/art';
import { Button, Field, Message, Pill, Screen, Txt } from '../ui/kit';
import { RepeatPicker } from '../ui/RepeatPicker';

const REPEATS = [
  { label: 'Once', value: null },
  { label: 'Every month', value: 1 },
  { label: 'Every 3 months', value: 3 },
  { label: 'Every 6 months', value: 6 },
  { label: 'Every year', value: 12 },
];

/** Adds an upkeep job or warranty, or edits one when opened with ?id=. */
export default function AddUpkeepScreen() {
  const { snapshot, activeHome, act } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [editing] = useState(() => snapshot?.upkeep.find((u) => u.id === id) ?? null);
  const [kind, setKind] = useState<UpkeepKind>(editing?.kind ?? 'task');
  const [title, setTitle] = useState(editing?.title ?? '');
  const [repeat, setRepeat] = useState<number | null | undefined>(editing ? editing.repeatEveryMonths : 3);
  const [dateText, setDateText] = useState(editing ? (editing.nextDue ? formatDay(editing.nextDue) : '') : formatDay(today()));
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const date = parseUserDate(dateText);
  const warranty = kind === 'warranty';
  // Only a finished one-off has no date, so only that may stay empty.
  const dateBad = !date && (dateText.trim() !== '' || !editing || editing.nextDue !== null);
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/chores'));

  const switchKind = (next: UpkeepKind) => {
    setKind(next);
    // The picker is hidden for warranties; don't bring back a half-typed number.
    setRepeat((r) => (r === undefined ? 3 : r));
    // Warranties usually run a year or more from today; jobs are often due now.
    setDateText(formatDay(next === 'warranty' ? addMonths(today(), 12) : today()));
  };

  const save = async () => {
    const repeatEveryMonths = warranty ? null : repeat;
    if (repeatEveryMonths === undefined) return;
    setBusy(true);
    setError(null);
    try {
      // A finished one-off that now repeats comes round again after one interval.
      const nextDue = date ?? (repeatEveryMonths ? addMonths(today(), repeatEveryMonths) : null);
      const details = { title, kind, repeatEveryMonths, nextDue, notes: notes || null };
      await act((b) => (editing ? b.updateUpkeep(editing.homeId, editing.id, details) : b.addUpkeep(activeHome!.id, details)));
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };

  if (id && !editing) {
    return (
      <Screen>
        <Message title="That’s gone" body="Someone may have removed it." action={<Button label="Back to Chores" onPress={close} />} />
      </Screen>
    );
  }

  return (
    <Screen padBottom={40}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={close}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: Math.max(theme.shape.borderWidth, 1), borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={18} strokeWidth={2.4} />
        </Pressable>
        <Txt variant="head" size={24} accessibilityRole="header">{!editing ? 'Add upkeep' : warranty ? 'Edit warranty' : 'Edit job'}</Txt>
        <View style={{ width: 44 }} />
      </View>

      {editing ? null : <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pill label="A job to repeat" selected={!warranty} onPress={() => switchKind('task')} />
        <Pill label="A warranty" selected={warranty} onPress={() => switchKind('warranty')} />
      </View>}

      <Field
        label={warranty ? 'What’s under warranty?' : 'What needs doing?'}
        value={title}
        onChangeText={setTitle}
        placeholder={warranty ? 'Fridge' : 'Service the aircon'}
        maxLength={80}
        autoFocus={!editing}
      />

      {!warranty ? (
        <RepeatPicker presets={REPEATS} units={UPKEEP_REPEAT.units} max={UPKEEP_REPEAT.max} value={repeat} onChange={setRepeat} />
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
      <Button label={editing ? 'Save changes' : warranty ? 'Add warranty' : 'Add job'} busy={busy} disabled={!title.trim() || dateBad || (!warranty && repeat === undefined)} onPress={save} />
    </Screen>
  );
}
