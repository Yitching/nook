import { Link, router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { homeProgress, stockRows, todaysChores } from '../../data/derive';
import { useNook } from '../../data/NookProvider';
import { billDueLabel, billsDueSoon } from '../../lib/bills';
import { formatShortDay, today } from '../../lib/dates';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoreLine } from '../../ui/ChoreLine';
import { FoodFace, foodColor, Icon, Mascot } from '../../ui/art';
import { Card, Chip, Divider, Row, Screen, SectionTitle, Txt } from '../../ui/kit';
import { Avatar, HomeSwitcherPill, StreakBadge, urgencyTone } from '../../ui/parts';
import { UpkeepLine } from '../../ui/UpkeepLine';
import { upkeepDueSoon } from '../../lib/upkeep';

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function TodayScreen() {
  const { snapshot, me, act } = useNook();
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const todayDate = today();

  const rows = useMemo(() => (snapshot ? stockRows(snapshot, todayDate) : []), [snapshot, todayDate]);
  const chores = useMemo(() => (snapshot && me ? todaysChores(snapshot, me, todayDate) : []), [snapshot, me, todayDate]);
  const progress = useMemo(() => (snapshot && me ? homeProgress(snapshot, me, todayDate) : null), [snapshot, me, todayDate]);
  if (!snapshot || !me || !progress) return null;

  const upkeepSoon = upkeepDueSoon(snapshot.upkeep, todayDate);
  const billsSoon = billsDueSoon(snapshot.bills, todayDate);
  const toBuy = snapshot.listItems.filter((l) => !l.checked);
  const rescue = rows.filter((r) => r.bucket === 'expired' || r.bucket === 'soon');
  const soonest = rescue.slice(0, 3);
  const memberName = (id: string | null) =>
    id === me ? 'You' : snapshot.members.find((m) => m.userId === id)?.displayName ?? 'Anyone';

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <HomeSwitcherPill />
        {fun ? (
          <StreakBadge days={progress.streak} />
        ) : (
          <View style={{ flexDirection: 'row' }} accessible accessibilityLabel={`${snapshot.members.length} members`}>
            {snapshot.members.slice(0, 4).map((m, i) => (
              <View key={m.userId} style={{ marginLeft: i ? -8 : 0, borderRadius: 16, borderWidth: 2, borderColor: c.bg }}>
                <Avatar name={m.userId === me ? 'You' : m.displayName} index={i} size={28} />
              </View>
            ))}
          </View>
        )}
      </View>

      {fun ? (
        <Card innerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, backgroundColor: c.soft }}>
          <Mascot size={76} label="Nooky, the nook mascot" />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt variant="head" size={22} accessibilityRole="header">
              {rescue.length === 0 ? 'All fresh in here!' : rescue.length === 1 ? '1 thing needs rescuing!' : `${rescue.length} things need rescuing!`}
            </Txt>
            <Txt size={14} color={c.muted}>
              {rescue.length === 0
                ? 'Nothing to use up this week. Nice work.'
                : progress.streak > 0
                  ? `Use them up to keep your ${progress.streak}-day streak going.`
                  : 'Use one up or tick off a chore to start a streak.'}
            </Txt>
          </View>
        </Card>
      ) : (
        <View style={{ gap: 4 }}>
          <Txt variant="head" size={32} accessibilityRole="header">{greeting(new Date().getHours())}</Txt>
          <Txt size={15} color={c.muted}>
            {formatShortDay(todayDate)} · {rescue.length === 0 ? 'nothing to use up this week' : `${rescue.length} to use up this week`}
          </Txt>
        </View>
      )}

      <View style={{ gap: 10 }}>
        <SectionTitle
          right={
            <Link href="/stock" style={{ paddingVertical: 4 }}>
              <Txt variant="heavy" size={14} color={c.link}>See all</Txt>
            </Link>
          }
        >
          {fun ? 'Rescue mission' : 'Use soon'}
        </SectionTitle>
        {soonest.length === 0 ? (
          <Card innerStyle={{ padding: 16 }}>
            <Txt size={14} color={c.muted}>Nothing is close to its date. Add things from the Stock tab.</Txt>
          </Card>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {soonest.map((r) => (
              <Card key={r.item.id} style={{ flex: 1 }} innerStyle={{ padding: 12, gap: 6, alignItems: fun ? 'center' : 'flex-start', minHeight: 120 }}>
                {fun ? <FoodFace urgency={r.urgency} color={foodColor(r.item.name)} size={42} /> : <Chip label={r.label} tone={urgencyTone(r)} />}
                <Txt variant="heavy" size={14} numberOfLines={2} style={{ textAlign: fun ? 'center' : 'left' }}>{r.item.name}</Txt>
                {fun ? <Chip label={r.label} tone={urgencyTone(r)} /> : <Txt size={13} color={c.muted}>{r.location?.name ?? ''}</Txt>}
              </Card>
            ))}
          </View>
        )}
      </View>

      {fun && progress.savedPercent !== null ? (
        <Card innerStyle={{ padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt variant="head" size={17}>Saved from the bin</Txt>
            <Txt variant="heavy" size={14} color={c.link}>{progress.savedPercent}%</Txt>
          </View>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={`${progress.savedPercent}% of food used this month`}
            style={{ height: 12, borderRadius: 6, backgroundColor: c.track, overflow: 'hidden' }}
          >
            <View style={{ width: `${progress.savedPercent}%`, height: '100%', borderRadius: 6, backgroundColor: c.primary }} />
          </View>
          <Txt size={13} color={c.muted}>{progress.used} rescued · {progress.binned} binned this month</Txt>
        </Card>
      ) : null}

      <View style={{ gap: 10 }}>
        <SectionTitle
          right={
            <Link href="/chores" accessibilityLabel="See all chores" style={{ paddingVertical: 4 }}>
              {fun ? (
                <Txt variant="bold" size={13} color={c.muted}>
                  {progress.leaderboard.slice(0, 3).map((p) => `${p.name} ${p.points}`).join(' · ')}
                </Txt>
              ) : (
                <Txt variant="heavy" size={14} color={c.link}>See all</Txt>
              )}
            </Link>
          }
        >
          {fun ? 'Chores' : 'Chores today'}
        </SectionTitle>
        <Card>
          {chores.length === 0 ? (
            <Pressable accessibilityRole="link" accessibilityLabel="No chores due today. See all chores" onPress={() => router.navigate('/chores')}>
              <Row>
                <Txt size={14} color={c.muted} style={{ flex: 1 }}>No chores due today.</Txt>
                <Icon name="chevronRight" size={16} color={c.muted} />
              </Row>
            </Pressable>
          ) : (
            chores.map((ch, i) => (
              <View key={ch.chore.id}>
                {i > 0 ? <Divider /> : null}
                <ChoreLine
                  row={ch}
                  open={{ label: `${ch.chore.title}, open Chores`, icon: 'chevronRight', onPress: () => router.navigate('/chores') }}
                  who={memberName(ch.chore.assigneeId)}
                  onToggle={() =>
                    act((b) => (ch.done ? (ch.myCompletionId ? b.uncompleteChore(ch.chore.homeId, ch.myCompletionId) : Promise.resolve()) : b.completeChore(ch.chore.homeId, ch.chore.id)))
                  }
                />
              </View>
            ))
          )}
        </Card>
      </View>

      {upkeepSoon.length > 0 ? (
        <View style={{ gap: 10 }}>
          <SectionTitle>Coming up at home</SectionTitle>
          <Card>
            {upkeepSoon.map(({ upkeep }, i) => (
              <View key={upkeep.id}>
                {i > 0 ? <Divider /> : null}
                <UpkeepLine upkeep={upkeep} />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <Link href="/lists" asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={`Shopping list, ${toBuy.length} to buy`}>
          <Card>
            <Row>
              <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="cart" size={19} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="heavy" size={15}>Shopping list</Txt>
                <Txt size={12} color={c.muted} numberOfLines={1}>
                  {toBuy.length === 0 ? 'Nothing to buy' : toBuy.slice(0, 4).map((l) => l.name).join(', ') + (toBuy.length > 4 ? '…' : '')}
                </Txt>
              </View>
              {toBuy.length > 0 ? <Chip label={`${toBuy.length} to buy`} tone="soft" /> : null}
              <Icon name="chevronRight" size={18} color={c.muted} />
            </Row>
          </Card>
        </Pressable>
      </Link>

      <Link href="/bills" asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={`Bills and expenses, ${billsSoon.length} due soon`}>
          <Card>
            <Row>
              <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="receipt" size={19} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="heavy" size={15}>Bills & expenses</Txt>
                <Txt size={12} color={c.muted} numberOfLines={1}>
                  {billsSoon.length === 0 ? 'Nothing due this week' : billsSoon.map(({ bill, days }) => `${bill.title} ${billDueLabel(days).toLowerCase()}`).join(', ')}
                </Txt>
              </View>
              {billsSoon.length > 0 ? <Chip label={`${billsSoon.length} due`} tone={billsSoon[0].days < 0 ? 'hot' : billsSoon[0].days <= 3 ? 'warm' : 'soft'} /> : null}
              <Icon name="chevronRight" size={18} color={c.muted} />
            </Row>
          </Card>
        </Pressable>
      </Link>
    </Screen>
  );
}
