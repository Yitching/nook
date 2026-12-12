import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../ui/art';
import { Button, Field, Pill, Screen, Txt } from '../ui/kit';

const REPEATS = [
  { label: 'Once', days: null },
  { label: 'Daily', days: 1 },
  { label: 'Every 3 days', days: 3 },
  { label: 'Weekly', days: 7 },
  { label: 'Fortnightly', days: 14 },
  { label: 'Monthly', days: 30 },
];
const POINTS = [5, 10, 15, 20];

export default function AddChoreScreen() {
  const { snapshot, me, activeHome, act } = useNook();
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState<string | null>(me);
  const [repeat, setRepeat] = useState<number | null>(7);
  const [points, setPoints] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await act((b) => b.addChore(activeHome!.id, { title, assigneeId: assignee, points, repeatEveryDays: repeat }));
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
        <Txt variant="head" size={24} accessibilityRole="header">Add chore</Txt>
        <View style={{ width: 44 }} />
      </View>

      <Field label="What needs doing?" value={title} onChangeText={setTitle} placeholder="Take out the recycling" maxLength={80} autoFocus />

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
      <Button label="Add chore" busy={busy} disabled={!title.trim()} onPress={save} />
    </Screen>
  );
}
