import { Link, router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { homeProgress, todaysChores } from '../../data/derive';
import { useNook } from '../../data/NookProvider';
import { repeatLabel } from '../../lib/chores';
import { daysBetween, formatShortDay, today } from '../../lib/dates';
import { useTheme } from '../../theme/ThemeProvider';
import { Crown, Icon } from '../../ui/art';
import { ChoreLine } from '../../ui/ChoreLine';
import { Card, Chip, Divider, Message, Row, Screen, SectionTitle, Txt } from '../../ui/kit';
import { Avatar } from '../../ui/parts';
import { UpkeepLine } from '../../ui/UpkeepLine';

export default function ChoresScreen() {
  const { snapshot, me, act } = useNook();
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
    <View style={{ flex: 1 }}>
      <Screen>
        <Txt variant="head" size={32} accessibilityRole="header">Chores</Txt>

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
          <SectionTitle>Today</SectionTitle>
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
                    onToggle={() => act((b) => (d.done ? (d.myCompletionId ? b.uncompleteChore(d.chore.homeId, d.myCompletionId) : Promise.resolve()) : b.completeChore(d.chore.homeId, d.chore.id)))}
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
                        <Txt size={12} color={c.muted}>{name(ch.assigneeId)} · {formatShortDay(ch.nextDue!)}</Txt>
                      </View>
                      <Txt variant="bold" size={13} color={c.muted}>{inDays === 1 ? 'tomorrow' : `in ${inDays} days`}</Txt>
                      <Icon name="pencil" size={16} color={c.muted} />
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
              <Link href="/add-upkeep" accessibilityLabel="Add upkeep or a warranty" style={{ paddingVertical: 4 }}>
                <Txt variant="heavy" size={14} color={c.link}>Add</Txt>
              </Link>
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
      </Screen>

      <Link href="/add-chore" asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a chore"
          style={{
            position: 'absolute', right: 20, bottom: 20, width: 60, height: 60, borderRadius: 30, backgroundColor: c.primary,
            alignItems: 'center', justifyContent: 'center', borderWidth: theme.shape.borderWidth >= 2 ? theme.shape.borderWidth : 0, borderColor: c.line,
            shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 6,
          }}
        >
          <Icon name="plus" size={26} color={c.onPrimary} strokeWidth={2.6} />
        </Pressable>
      </Link>
    </View>
  );
}
