import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { TextInput, View } from 'react-native';
import type { Backend } from '../data/backend';
import { useNook } from '../data/NookProvider';
import { addDays, formatDay, formatShortDay, parseUserDate, today } from '../lib/dates';
import { DAY_UNITS, type Gap } from '../lib/repeat';
import { useTheme } from '../theme/ThemeProvider';
import { Button, Field, Message, Pill, Screen, Txt } from '../ui/kit';
import { useDiscardGuard } from '../ui/useDiscardGuard';
import { useToast } from '../ui/Toast';
import { FormHeader } from '../ui/FormHeader';
import { useAddingTo } from '../ui/AddingTo';
import { DateField } from '../ui/DateField';
import { RepeatPicker } from '../ui/RepeatPicker';

const REPEATS: { label: string; value: Gap | null }[] = [
  { label: 'Once', value: null },
  { label: 'Daily', value: { n: 1, in: 'days' } },
  { label: 'Every 3 days', value: { n: 3, in: 'days' } },
  { label: 'Weekly', value: { n: 7, in: 'days' } },
  { label: 'Fortnightly', value: { n: 14, in: 'days' } },
  { label: 'Monthly', value: { n: 30, in: 'days' } },
];
const POINTS = [5, 10, 15, 20];

/** Adds a chore, or edits one when opened with ?id=. */
export default function AddChoreScreen() {
  const { snapshot, me, activeHome, act } = useNook();
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const { id, date: onDate } = useLocalSearchParams<{ id?: string; date?: string }>();
  const [editing] = useState(() => snapshot?.chores.find((ch) => ch.id === id) ?? null);
  const [title, setTitle] = useState(editing?.title ?? '');
  // A chore can still point at someone who has left; that becomes "Anyone".
  const [assignee, setAssignee] = useState<string | null>(
    editing ? (snapshot?.members.some((m) => m.userId === editing.assigneeId) ? editing.assigneeId : null) : me,
  );
  const [repeat, setRepeat] = useState<Gap | null | undefined>(editing ? editing.repeatEveryDays ? { n: editing.repeatEveryDays, in: 'days' } : null : { n: 7, in: 'days' });
  const [points, setPoints] = useState(editing?.points ?? 10);
  const [dateText, setDateText] = useState(editing ? (editing.nextDue ? formatDay(editing.nextDue) : '') : formatDay(parseUserDate(onDate ?? '') ?? today()));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const date = parseUserDate(dateText);
  // Only a finished one-off has no date, so only that may stay empty.
  const dateBad = !date && (dateText.trim() !== '' || !editing || editing.nextDue !== null);
  const { picker, toHome, switching, saved } = useAddingTo(!!editing);
  // Someone who isn't in the home it's going into can't do it.
  const who = snapshot?.members.some((m) => m.userId === assignee) ? assignee : null;
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/chores'));
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const dateField = useRef<ComponentRef<typeof TextInput>>(null);
  const [tried, setTried] = useState(false);
  const toast = useToast();
  const now = JSON.stringify([title, assignee, repeat, points, dateText]);
  const [start] = useState(now);
  const { requestClose, leave, discardSheet } = useDiscardGuard(now !== start, close);
  const missing = !title.trim() ? 'Type what needs doing first.' : dateBad ? 'Check the date first.' : repeat === undefined ? 'Choose how often first.' : null;

  const run = async <T,>(change: (b: Backend) => Promise<T>, said: string, undo?: (b: Backend, result: T) => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const result = await act(change);
      toast({ text: said, undo: undo && (() => act((b) => undo(b, result))) });
      saved();
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };
  const save = async () => {
    if (missing) {
      setTried(true);
      (!title.trim() ? nameField : dateBad ? dateField : null)?.current?.focus();
      return;
    }
    if (repeat === undefined || switching) return;
    const details = { title, assigneeId: who, points, repeatEveryDays: repeat?.n ?? null };
    // A finished one-off that now repeats comes round again after one interval.
    const nextDue = date ?? (repeat ? addDays(today(), repeat.n) : null);
    const homeId = activeHome!.id;
    return run<string | void>(
      (b) => (editing ? b.updateChore(editing.homeId, editing.id, { ...details, nextDue }) : b.addChore(homeId, { ...details, nextDue })),
      `${title.trim()} ${editing ? 'saved' : `added${toHome}`}${nextDue ? `, ${editing ? 'next' : 'first'} due ${formatShortDay(nextDue)}` : ''}.`,
      editing ? undefined : (b, added) => b.deleteChore(homeId, added!),
    );
  };

  if (id && !editing) {
    return (
      <Screen>
        <Message title="That chore is gone" body="Someone may have deleted it." action={<Button label="Back to Chores" onPress={close} />} />
      </Screen>
    );
  }

  return (
    <Screen padBottom={40}>
      <FormHeader title={editing ? 'Edit chore' : 'Add chore'} onClose={requestClose} />
      {picker}

      <Field ref={nameField} error={tried && !title.trim() ? missing : null} label="What needs doing?" value={title} onChangeText={setTitle} placeholder="Take out the recycling" maxLength={80} autoFocus={!editing} />

      <View style={{ gap: 8 }}>
        <Txt variant="heavy" size={15}>Who does it</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill compact label="Anyone" selected={who === null} onPress={() => setAssignee(null)} />
          {snapshot?.members.map((m) => (
            <Pill key={m.userId} compact label={m.userId === me ? 'You' : m.displayName} selected={who === m.userId} onPress={() => setAssignee(m.userId)} />
          ))}
        </View>
      </View>

      <RepeatPicker presets={REPEATS} units={DAY_UNITS} value={repeat} onChange={setRepeat} />

      <DateField fieldRef={dateField} label={editing ? 'Next due' : 'First due'} value={dateText} onChangeText={setDateText} bad={dateBad} />

      {fun ? <View style={{ gap: 8 }}>
        <Txt variant="heavy" size={15}>Points</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {POINTS.map((p) => (
            <Pill key={p} compact label={`${p}`} selected={points === p} onPress={() => setPoints(p)} />
          ))}
        </View>
        <Txt size={13} color={c.muted}>
          Bigger jobs, bigger points. They count towards the chore chart.
        </Txt>
      </View> : null}

      {error || tried && missing?.startsWith('Choose') ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error ?? missing}</Txt> : null}
      {discardSheet}
      <Button label={editing ? 'Save changes' : 'Add chore'} busy={busy || switching} onPress={save} />
      {editing ? (
        <Button
          kind="danger"
          label={confirmDelete ? 'Tap again to delete for everyone' : 'Delete chore'}
          onPress={() => {
            if (busy) return;
            if (confirmDelete) run((b) => b.deleteChore(editing.homeId, editing.id), `${editing.title} deleted.`, (b) => b.addChore(editing.homeId, editing));
            else setConfirmDelete(true);
          }}
        />
      ) : null}
    </Screen>
  );
}
