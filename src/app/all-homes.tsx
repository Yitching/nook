import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { homeDue, personWho } from '../data/derive';
import { useNook } from '../data/NookProvider';
import type { HomeSnapshot, HomeSummary } from '../data/types';
import { billAmountLabel, billDueLabel } from '../lib/bills';
import { daysBetween, today } from '../lib/dates';
import { upkeepDueLabel } from '../lib/upkeep';
import { useTheme } from '../theme/ThemeProvider';
import { ChoreLine } from '../ui/ChoreLine';
import { FormHeader } from '../ui/FormHeader';
import { Icon } from '../ui/art';
import { Card, Divider, Row, Screen, SectionTitle, TextAction, Txt } from '../ui/kit';
import { useToggleChore } from '../ui/useToggleChore';

/** What needs you today in every home you're in, without switching between them. */
export default function AllHomesScreen() {
  const { homes, activeHome, snapshot, otherHomes, refreshOthers, keepOthersFresh, me } = useNook();
  const c = useTheme().theme.colors;
  useEffect(() => {
    keepOthersFresh(true);
    return () => keepOthersFresh(false);
  }, [keepOthersFresh]);
  // Opening it is asking for the latest.
  useEffect(() => {
    void refreshOthers(true);
    // Not each time the homes are read again, or every change would load them twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeHome?.id]);
  if (!me) return null;
  const sorted = [...homes].sort((a, b) => Number(b.id === activeHome?.id) - Number(a.id === activeHome?.id));

  return (
    <Screen padBottom={40}>
      <FormHeader title="All my homes" onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} back />
      <Txt size={14} color={c.muted}>Chores and bills that are yours or anyone’s, and food to use up.</Txt>
      {sorted.map((h) => {
        const s = h.id === activeHome?.id ? snapshot : otherHomes[h.id];
        return s ? <OneHome key={h.id} home={h} snapshot={s} me={me} /> : (
          <View key={h.id} style={{ gap: 8 }}>
            <SectionTitle>{h.name}</SectionTitle>
            <Card innerStyle={{ padding: 16 }}><ActivityIndicator color={c.primary} accessibilityLabel={`Loading ${h.name}`} /></Card>
          </View>
        );
      })}
    </Screen>
  );
}

function OneHome({ home, snapshot, me }: { home: HomeSummary; snapshot: HomeSnapshot; me: string }) {
  const { activeHome, setActiveHome, switching } = useNook();
  const c = useTheme().theme.colors;
  const toggle = useToggleChore();
  const on = today();
  const due = homeDue(snapshot, me, on);
  const go = async (to: Href) => {
    if (switching) return;
    if (home.id !== activeHome?.id) await setActiveHome(home.id);
    router.dismissTo('/');
    if (to !== '/') router.navigate(to);
  };
  const line = (key: string, title: string, about: string, to: Href) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${title}, ${about}. Open in ${home.name}`} onPress={() => go(to)}>
      <Row>
        <View style={{ flex: 1 }}>
          <Txt variant="heavy" size={15}>{title}</Txt>
          <Txt size={13} color={c.muted}>{about}</Txt>
        </View>
        <Icon name="chevronRight" size={18} color={c.muted} />
      </Row>
    </Pressable>
  );
  const names = due.food.map((r) => r.item.name);
  const rows = [
    ...due.chores.map((d) => (
      <ChoreLine
        key={d.chore.id}
        row={d}
        who={d.done ? `Done by ${personWho(snapshot, me, d.doneBy)}` : d.chore.assigneeId === me ? 'You' : 'Anyone'}
        open={{ label: `${d.chore.title}, open in ${home.name}`, icon: 'chevronRight', onPress: () => go('/chores') }}
        onToggle={() => toggle(d)}
      />
    )),
    ...due.bills.map((b) => line(b.id, b.title, `${billAmountLabel(b)} · ${billDueLabel(daysBetween(on, b.nextDue!)).toLowerCase()}`, '/bills')),
    ...due.upkeep.map((u) => line(u.id, u.title, upkeepDueLabel(u, daysBetween(on, u.nextDue!)), '/chores')),
    ...(names.length ? [line('food', `${names.length} to use up`, `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`, '/stock')] : []),
  ];
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle right={<TextAction label="Open" name={`Open ${home.name}`} onPress={() => go('/')} />}>{home.name}</SectionTitle>
      <Card>
        {rows.length ? rows.map((row, i) => <View key={row.key}>{i > 0 ? <Divider /> : null}{row}</View>) : <Row><Txt size={14} color={c.muted}>Nothing waiting for you here.</Txt></Row>}
      </Card>
    </View>
  );
}
