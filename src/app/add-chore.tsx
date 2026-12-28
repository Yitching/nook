import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { addDays, formatDay, parseUserDate, today } from '../lib/dates';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../ui/art';
import { Button, Field, Message, Pill, Screen, Txt } from '../ui/kit';

const REPEATS = [
  { label: 'Once', days: null },
  { label: 'Daily', days: 1 },
  { label: 'Every 3 days', days: 3 },
  { label: 'Weekly', days: 7 },
  { label: 'Fortnightly', days: 14 },
  { label: 'Monthly', days: 30 },
];
const POINTS = [5, 10, 15, 20];

/** Adds a chore, or edits one when opened with ?id=. */
export default function AddChoreScreen() {
  const { snapshot, me, activeHome, act } = useNook();
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [editing] = useState(() => snapshot?.chores.find((ch) => ch.id === id) ?? null);
  const [title, setTitle] = useState(editing?.title ?? '');
  // A chore can still point at someone who has left; that becomes "Anyone".
  const [assignee, setAssignee] = useState<string | null>(
    editing ? (snapshot?.members.some((m) => m.userId === editing.assigneeId) ? editing.assigneeId : null) : me,
  );
  const [repeat, setRepeat] = useState<number | null>(editing ? editing.repeatEveryDays : 7);
  const [points, setPoints] = useState(editing?.points ?? 10);
  const [dateText, setDateText] = useState(editing?.nextDue ? formatDay(editing.nextDue) : '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const date = parseUserDate(dateText);
  // Only a finished one-off has no date, so only that may stay empty.
  const dateBad = !!editing && !date && (dateText.trim() !== '' || editing.nextDue !== null);
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/chores'));

  const run = async (change: Parameters<typeof act>[0]) => {
    setBusy(true);
    setError(null);
    try {
      await act(change);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };
  const save = () => {
    const details = { title, assigneeId: assignee, points, repeatEveryDays: repeat };
    // A finished one-off that now repeats comes round again after one interval.
    const nextDue = date ?? (repeat ? addDays(today(), repeat) : null);
    return run((b) => (editing ? b.updateChore(editing.homeId, editing.id, { ...details, nextDue }) : b.addChore(activeHome!.id, details)));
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
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={close}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: Math.max(theme.shape.borderWidth, 1), borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={18} strokeWidth={2.4} />
        </Pressable>
        <Txt variant="head" size={24} accessibilityRole="header">{editing ? 'Edit chore' : 'Add chore'}</Txt>
        <View style={{ width: 44 }} />
      </View>

      <Field label="What needs doing?" value={title} onChangeText={setTitle} placeholder="Take out the recycling" maxLength={80} autoFocus={!editing} />

      <View style={{ gap: 8 }}>
        <Txt variant="heavy" size={14}>Who does it</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill compact label="Anyone" selected={assignee === null} onPress={() => setAssignee(null)} />
          {snapshot?.members.map((m) => (
            <Pill key={m.userId} compact label={m.userId === me ? 'You' : m.displayName} selected={assignee === m.userId} onPress={() => setAssignee(m.userId)} />
          ))}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Txt variant="heavy" size={14}>How often</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {REPEATS.map((r) => (
            <Pill key={r.label} compact label={r.label} selected={repeat === r.days} onPress={() => setRepeat(r.days)} />
          ))}
        </View>
      </View>

      {editing ? (
        <View style={{ gap: 6 }}>
          <Field label="Next due" value={dateText} onChangeText={setDateText} placeholder="30 Jun 2027" />
          {dateBad ? <Txt variant="bold" size={13} color={c.danger}>Try a date like 30 Jun 2027.</Txt> : null}
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Txt variant="heavy" size={14}>Points</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {POINTS.map((p) => (
            <Pill key={p} compact label={`${p}`} selected={points === p} onPress={() => setPoints(p)} />
          ))}
        </View>
        <Txt size={13} color={c.muted}>
          {fun ? 'Bigger jobs, bigger points. They count towards the chore chart.' : 'Points count towards the chore chart for anyone who has fun extras on.'}
        </Txt>
      </View>

      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
      <Button label={editing ? 'Save changes' : 'Add chore'} busy={busy} disabled={!title.trim() || dateBad} onPress={save} />
      {editing ? (
        <Button
          kind="danger"
          label={confirmDelete ? 'Tap again to delete for everyone' : 'Delete chore'}
          onPress={() => {
            if (busy) return;
            if (confirmDelete) run((b) => b.deleteChore(editing.homeId, editing.id));
            else setConfirmDelete(true);
          }}
        />
      ) : null}
    </Screen>
  );
}
