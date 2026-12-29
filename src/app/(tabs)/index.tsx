import { Link, router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { homeProgress, stockRows, personWho, todaysChores, type StockRow } from '../../data/derive';
import { useNook } from '../../data/NookProvider';
import { billDueLabel, billsDueSoon } from '../../lib/bills';
import { formatShortDay, today } from '../../lib/dates';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoreLine } from '../../ui/ChoreLine';
import { Icon, Mascot } from '../../ui/art';
import { BillLine } from '../../ui/BillLine';
import { ItemSheet } from '../../ui/ItemSheet';
import { Card, Chip, Divider, Row, Screen, SectionTitle, TextAction, Txt } from '../../ui/kit';
import { Elsewhere } from '../../ui/Elsewhere';
import { SinceLastLooked } from '../../ui/SinceLastLooked';
import { HomeButton, HomeSwitcherPill, ItemRow } from '../../ui/parts';
import { PointsCard } from '../../ui/Points';
import { Hint } from '../../ui/Hint';
import { useBigText } from '../../ui/useBigText';
import { useToggleChore } from '../../ui/useToggleChore';
import { UpkeepLine } from '../../ui/UpkeepLine';
import { upkeepDueSoon } from '../../lib/upkeep';

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const ADD: { label: string; name: string; href: Href }[] = [
  { label: 'Stock', name: 'Add food or another item to Stock', href: '/add-item' },
  { label: 'Shopping', name: 'Add to the shopping list', href: '/lists?add=1' },
  { label: 'Expense', name: 'Add an expense', href: '/add-expense' },
  { label: 'Chore', name: 'Add a chore', href: '/add-chore' },
];

export default function TodayScreen() {
  const { snapshot, me } = useNook();
  const toggleChore = useToggleChore();
  const { big: tight, probe } = useBigText();
  const { width, height } = useWindowDimensions();
  const [picked, setPicked] = useState<StockRow | null>(null);
  const { theme, fun, scale } = useTheme();
  const c = theme.colors;
  const todayDate = today();

  const rows = useMemo(() => (snapshot ? stockRows(snapshot, todayDate) : []), [snapshot, todayDate]);
  const chores = useMemo(() => (snapshot && me ? todaysChores(snapshot, me, todayDate) : []), [snapshot, me, todayDate]);
  const progress = useMemo(() => (snapshot && me ? homeProgress(snapshot, me, todayDate) : null), [snapshot, me, todayDate]);
  if (!snapshot || !me || !progress) return null;

  const upkeepSoon = upkeepDueSoon(snapshot.upkeep, todayDate);
  const billsSoon = billsDueSoon(snapshot.bills, todayDate);
  const urgentBills = billsSoon.filter(({ days }) => days <= 3);
  const choresLeft = chores.filter((ch) => !ch.done).length;
  const toBuy = snapshot.listItems.filter((l) => !l.checked);
  const rescue = rows.filter((r) => r.bucket === 'expired' || r.bucket === 'soon');
  // Leave room for bills and chores when there are some.
  const soonest = rescue.slice(0, urgentBills.length && choresLeft ? 2 : 3);
  const memberName = (id: string | null) =>
    id === me ? 'You' : snapshot.members.find((m) => m.userId === id)?.displayName ?? 'Anyone';

  return (
    <Screen>
      {probe}
      <View style={{ flexDirection: 'row', flexWrap: width < 250 * scale ? 'wrap' : 'nowrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <HomeSwitcherPill />
        <HomeButton />
      </View>

      <Hint id="home-button" text="Members, invites, themes and reminders are under Home, just above." />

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
          <Txt variant="head" size={height < 700 ? 26 : 32} accessibilityRole="header">{greeting(new Date().getHours())}</Txt>
          <Txt size={15} color={c.muted}>
            {[
              formatShortDay(todayDate),
              rescue.length ? `${rescue.length} to use up` : 'nothing to use up',
              choresLeft ? `${choresLeft} ${choresLeft === 1 ? 'chore' : 'chores'}` : null,
              urgentBills.length ? `${urgentBills.length} ${urgentBills.length === 1 ? 'bill' : 'bills'} to pay` : null,
            ].filter(Boolean).join(' · ')}
          </Txt>
        </View>
      )}

      <SinceLastLooked />
      <Elsewhere />

      <View role="group" accessibilityLabel="Add" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: width < 375 ? 4 : 6 }}>
        {ADD.filter((a) => a.href !== '/add-expense' || snapshot.billsReady).map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.name}
            onPress={() => router.push(a.href)}
            style={{ flexGrow: 1, flexBasis: tight ? '40%' : 'auto', minHeight: 44, justifyContent: 'center' }}
          >
            {/* Drawn smaller than the 44 that's easy to tap. */}
            <View style={{ minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: width < 375 ? 3 : 5, borderRadius: 17, borderWidth: Math.min(Math.max(theme.shape.borderWidth, 1), 2), borderColor: c.control, backgroundColor: c.surface }}>
              <Icon name="plus" size={13} color={c.link} strokeWidth={3} />
              <Txt variant="heavy" size={13}>{a.label}</Txt>
            </View>
          </Pressable>
        ))}
      </View>

      {fun ? <PointsCard board={progress.leaderboard} me={me} streak={progress.streak} /> : null}

      <View style={{ gap: 6 }}>
        <SectionTitle
          right={
            <TextAction label={rescue.length > soonest.length ? `See all ${rescue.length}` : 'See all'} name="See all stock" onPress={() => router.navigate('/stock')} />
          }
        >
          {fun ? 'Rescue mission' : 'Use soon'}
        </SectionTitle>
        {soonest.length > 0 && height >= 700 ? <Hint id="use-soon" after="home-button" text="Tap a food when you’ve used it up." /> : null}
        {soonest.length === 0 ? (
          <Card innerStyle={{ padding: 16 }}>
            <Txt size={14} color={c.muted}>Nothing is close to its date.</Txt>
          </Card>
        ) : (
          <Card>
            {soonest.map((r, i) => (
              <View key={r.item.id}>
                {i > 0 ? <Divider /> : null}
                <ItemRow row={r} onPress={() => setPicked(r)} />
              </View>
            ))}
          </Card>
        )}
      </View>

      {urgentBills.length > 0 ? (
        <View style={{ gap: 4 }}>
          <SectionTitle right={<TextAction label="See all" name="See all bills" onPress={() => router.navigate('/bills')} />}>Bills to pay</SectionTitle>
          <Card>
            {urgentBills.map(({ bill }, i) => (
              <View key={bill.id}>
                {i > 0 ? <Divider /> : null}
                <BillLine bill={bill} payer={memberName(bill.payerId)} on={todayDate} />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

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
            <TextAction label="See all" name="See all chores" onPress={() => router.navigate('/chores')} />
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
                  who={ch.done ? `Done by ${personWho(snapshot, me, ch.doneBy)}` : memberName(ch.chore.assigneeId)}
                  onToggle={() => toggleChore(ch)}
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
                <Txt size={13} color={c.muted} numberOfLines={1}>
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
                <Txt size={13} color={c.muted} numberOfLines={1}>
                  {billsSoon.length === 0 ? 'Nothing due this week' : billsSoon.map(({ bill, days }) => `${bill.title} ${billDueLabel(days).toLowerCase()}`).join(', ')}
                </Txt>
              </View>
              {billsSoon.length > 0 ? <Chip label={`${billsSoon.length} due`} tone={billsSoon[0].days < 0 ? 'hot' : billsSoon[0].days <= 3 ? 'warm' : 'soft'} /> : null}
              <Icon name="chevronRight" size={18} color={c.muted} />
            </Row>
          </Card>
        </Pressable>
      </Link>

      <ItemSheet row={picked} onClose={() => setPicked(null)} />
    </Screen>
  );
}
