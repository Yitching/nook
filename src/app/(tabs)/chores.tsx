import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { homeProgress, todaysChores } from '../../data/derive';
import { useNook } from '../../data/NookProvider';
import { repeatLabel } from '../../lib/chores';
import { daysBetween, formatShortDay, today } from '../../lib/dates';
import { useTheme } from '../../theme/ThemeProvider';
import { Crown } from '../../ui/art';
import { ChoreCalendar } from '../../ui/ChoreCalendar';
import { ChoreLine } from '../../ui/ChoreLine';
import { AddPill, Card, Chip, Divider, Message, Pill, Row, Screen, SectionTitle, Txt } from '../../ui/kit';
import { Avatar, TabTitle } from '../../ui/parts';
import { UpkeepLine } from '../../ui/UpkeepLine';
import { useToggleChore } from '../../ui/useToggleChore';

export default function ChoresScreen() {
  const { snapshot, me } = useNook();
  const [calendar, setCalendar] = useState(false);
  const toggleChore = useToggleChore();
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const todayDate = today();
  const due = useMemo(() => (snapshot && me ? todaysChores(snapshot, me, todayDate) : []), [snapshot, me, todayDate]);
  if (!snapshot || !me) return null;

  const progress = homeProgress(snapshot, me, todayDate);
  const dueIds = new Set(due.map((d) => d.chore.id));
  const upcoming = snapshot.chores
    .filter((ch) => !dueIds.has(ch.id) && ch.nextDue && ch.nextDue > todayDate)
    .sort((a, b) => (a.nextDue! < b.nextDue! ? -1 : 1));
  // Soonest first; finished one-offs and ended warranties last.
  const upkeep = [...snapshot.upkeep].sort((a, b) => (a.nextDue ?? '9999').localeCompare(b.nextDue ?? '9999'));
  const name = (id: string | null) => (id === me ? 'You' : snapshot.members.find((m) => m.userId === id)?.displayName ?? 'Anyone');

  const edit = (id: string) => router.push(`/add-chore?id=${encodeURIComponent(id)}`);

  return (
    <Screen>
      <TabTitle>Chores</TabTitle>
      <View role="group" accessibilityLabel="Show as" style={{ flexDirection: 'row', gap: 8 }}>
        <Pill compact label="List" selected={!calendar} onPress={() => setCalendar(false)} />
        <Pill compact label="Calendar" selected={calendar} onPress={() => setCalendar(true)} />
      </View>
      {calendar ? (
        <ChoreCalendar snapshot={snapshot} due={due} name={name} />
      ) : (
        <>
          {fun ? (
            <Card innerStyle={{ padding: 14, gap: 10 }}>
              <Txt variant="head" size={17}>This month’s chore chart</Txt>
              {progress.leaderboard.map((p, i) => (
                <View key={p.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar name={p.name} index={snapshot.members.findIndex((m) => m.userId === p.userId)} size={30} />
                  <Txt variant="heavy" size={15} style={{ flex: 1 }}>{p.name}</Txt>
                  {i === 0 && p.points > 0 ? <Crown /> : null}
                  <Chip label={`${p.points} pts`} tone="ok" />
                </View>
              ))}
            </Card>
          ) : null}

          <View style={{ gap: 8 }}>
            <SectionTitle right={<AddPill label="Add chore" onPress={() => router.push('/add-chore')} />}>Today</SectionTitle>
            <Card>
              {due.length === 0 ? (
                <Row><Txt size={14} color={c.muted}>Nothing due today.</Txt></Row>
              ) : (
                due.map((d, i) => (
                  <View key={d.chore.id}>
                    {i > 0 ? <Divider /> : null}
                    <ChoreLine
                      row={d}
                      open={{ label: `Edit ${d.chore.title}`, icon: 'pencil', onPress: () => edit(d.chore.id) }}
                      who={`${name(d.chore.assigneeId)} · ${repeatLabel(d.chore.repeatEveryDays).toLowerCase()}`}
                      onToggle={() => toggleChore(d)}
                    />
                  </View>
                ))
              )}
            </Card>
          </View>

          {upcoming.length > 0 ? (
            <View style={{ gap: 8 }}>
              <SectionTitle>Coming up</SectionTitle>
              <Card>
                {upcoming.map((ch, i) => {
                  const inDays = daysBetween(todayDate, ch.nextDue!);
                  return (
                    <View key={ch.id}>
                      {i > 0 ? <Divider /> : null}
                      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${ch.title}`} onPress={() => edit(ch.id)}>
                      <Row>
                        <View style={{ flex: 1 }}>
                          <Txt variant="heavy" size={15}>{ch.title}</Txt>
                          <Txt size={13} color={c.muted}>{name(ch.assigneeId)} · {formatShortDay(ch.nextDue!)}</Txt>
                        </View>
                        <Txt variant="bold" size={13} color={c.muted}>{inDays === 1 ? 'tomorrow' : `in ${inDays} days`}</Txt>
                        <Txt variant="heavy" size={14} color={c.link}>Edit</Txt>
                      </Row>
                      </Pressable>
                    </View>
                  );
                })}
              </Card>
            </View>
          ) : null}

          {snapshot.chores.length === 0 ? (
            <Message title="No chores yet" body="Add the jobs your home shares, like bins, plants and wiping down the fridge." />
          ) : null}

          <View style={{ gap: 8 }}>
            <SectionTitle
              right={
                <AddPill label="Add upkeep" name="Add upkeep or a warranty" onPress={() => router.push('/add-upkeep')} />
              }
            >
              Upkeep & warranties
            </SectionTitle>
            <Card>
              {upkeep.length === 0 ? (
                <Row>
                  <Txt size={14} color={c.muted}>
                    Bigger jobs that come round every few months, like servicing the aircon, and warranties you don’t want to miss.
                  </Txt>
                </Row>
              ) : (
                upkeep.map((u, i) => (
                  <View key={u.id}>
                    {i > 0 ? <Divider /> : null}
                    <UpkeepLine upkeep={u} />
                  </View>
                ))
              )}
            </Card>
          </View>
        </>
      )}
    </Screen>
  );
}
