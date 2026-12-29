import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { TextInput, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { UpkeepKind } from '../data/types';
import { addMonths, formatDay, formatShortDay, parseUserDate, today } from '../lib/dates';
import { addGap, ALL_UNITS, daysAhead, gapToSave, savedGap, type Gap } from '../lib/repeat';
import { useTheme } from '../theme/ThemeProvider';
import { Button, Field, Message, Pill, Screen, Txt } from '../ui/kit';
import { UPKEEP_TASK_WINDOW } from '../lib/upkeep';
import { useDiscardGuard } from '../ui/useDiscardGuard';
import { useToast } from '../ui/Toast';
import { FormHeader } from '../ui/FormHeader';
import { useAddingTo } from '../ui/AddingTo';
import { DateField } from '../ui/DateField';
import { RepeatPicker } from '../ui/RepeatPicker';

const REPEATS: { label: string; value: Gap | null }[] = [
  { label: 'Once', value: null },
  { label: 'Every month', value: { n: 1, in: 'months' } },
  { label: 'Every 3 months', value: { n: 3, in: 'months' } },
  { label: 'Every 6 months', value: { n: 6, in: 'months' } },
  { label: 'Every year', value: { n: 12, in: 'months' } },
];

/** Adds an upkeep job or warranty, or edits one when opened with ?id=. */
export default function AddUpkeepScreen() {
  const { snapshot, activeHome, act } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const { id, date: onDate } = useLocalSearchParams<{ id?: string; date?: string }>();
  const [editing] = useState(() => snapshot?.upkeep.find((u) => u.id === id) ?? null);
  // The day picked on the calendar, if it was opened from there.
  const firstDate = parseUserDate(onDate ?? '') ?? today();
  const [kind, setKind] = useState<UpkeepKind>(editing?.kind ?? 'task');
  const [title, setTitle] = useState(editing?.title ?? '');
  const [repeat, setRepeat] = useState<Gap | null | undefined>(editing ? savedGap(editing) : { n: 3, in: 'months' });
  const [dateText, setDateText] = useState(editing ? (editing.nextDue ? formatDay(editing.nextDue) : '') : formatDay(firstDate));
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const date = parseUserDate(dateText);
  const warranty = kind === 'warranty';
  // Only a finished one-off has no date, so only that may stay empty.
  const dateBad = !date && (dateText.trim() !== '' || !editing || editing.nextDue !== null);
  const { picker, toHome, switching, saved } = useAddingTo(!!editing);
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/chores'));
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const dateField = useRef<ComponentRef<typeof TextInput>>(null);
  const [tried, setTried] = useState(false);
  const toast = useToast();
  const now = JSON.stringify([title, kind, repeat, notes, dateText]);
  const [start] = useState(now);
  const { requestClose, leave, discardSheet } = useDiscardGuard(now !== start, close);
  const missing = !title.trim() ? 'Type a name first.' : dateBad ? 'Check the date first.' : kind === 'task' && repeat === undefined ? 'Choose how often first.' : null;

  const ahead = daysAhead(UPKEEP_TASK_WINDOW, gapToSave(repeat ?? null));

  const switchKind = (next: UpkeepKind) => {
    setKind(next);
    // The picker is hidden for warranties; don't bring back a half-typed number.
    setRepeat((r) => (r === undefined ? { n: 3, in: 'months' } : r));
    // Warranties usually run a year or more from today; jobs are often due now.
    setDateText(formatDay(next === 'warranty' ? addMonths(today(), 12) : firstDate));
  };

  const save = async () => {
    if (missing) {
      setTried(true);
      (!title.trim() ? nameField : dateBad ? dateField : null)?.current?.focus();
      return;
    }
    const gap = warranty ? null : repeat;
    if (gap === undefined || switching) return;
    setBusy(true);
    setError(null);
    try {
      // A finished one-off that now repeats comes round again after one interval.
      const nextDue = date ?? (gap ? addGap(today(), gap) : null);
      const details = { title, kind, ...gapToSave(gap), nextDue, notes: notes || null };
      const homeId = activeHome!.id;
      const added = await act<string | void>((b) => (editing ? b.updateUpkeep(editing.homeId, editing.id, details) : b.addUpkeep(homeId, details)));
      toast({ undo: added ? () => act((b) => b.deleteUpkeep(homeId, added)) : undefined, text: `${title.trim()} ${editing ? 'saved' : `added${toHome}`}${nextDue ? `, ${warranty ? 'ends' : 'due'} ${formatShortDay(nextDue)} ${nextDue.slice(0, 4)}` : ''}.` });
      saved();
      leave();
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
      <FormHeader title={!editing ? 'Add upkeep' : warranty ? 'Edit warranty' : 'Edit job'} onClose={requestClose} />
      {picker}

      {editing ? null : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill label="A job to repeat" selected={!warranty} onPress={() => switchKind('task')} />
        <Pill label="A warranty" selected={warranty} onPress={() => switchKind('warranty')} />
      </View>}

      <Field
        ref={nameField} error={tried && !title.trim() ? missing : null}
        label={warranty ? 'What’s under warranty?' : 'What needs doing?'}
        value={title}
        onChangeText={setTitle}
        placeholder={warranty ? 'Fridge' : 'Service the aircon'}
        maxLength={80}
        autoFocus={!editing}
      />

      {!warranty ? (
        <RepeatPicker presets={REPEATS} units={ALL_UNITS} value={repeat} onChange={setRepeat} />
      ) : null}

      <View style={{ gap: 4 }}>
        <DateField fieldRef={dateField} label={warranty ? 'Warranty ends' : 'Next due'} value={dateText} onChangeText={setDateText} bad={!!dateText.trim() && !date} />
        {dateText.trim() && !date ? null : (
          <Txt size={13} color={c.muted}>
            {warranty ? 'nook reminds you a month before it ends.' : ahead >= UPKEEP_TASK_WINDOW ? 'It shows on Today two weeks before it’s due.' : ahead > 0 ? `It shows on Today ${ahead === 1 ? 'the day' : `${ahead} days`} before it’s due.` : 'It shows on Today when it’s due.'}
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

      {error || tried && missing?.startsWith('Choose') ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error ?? missing}</Txt> : null}
      {discardSheet}
      <Button label={editing ? 'Save changes' : warranty ? 'Add warranty' : 'Add job'} busy={busy || switching} onPress={save} />
    </Screen>
  );
}
