import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../../data/NookProvider';
import { billsDueSoon, monthSpending } from '../../lib/bills';
import { addDays, formatMonthYear, formatShortDay, today } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { monthStart } from '../../lib/progress';
import { useTheme } from '../../theme/ThemeProvider';
import { BillLine } from '../../ui/BillLine';
import { AddPill, Card, Divider, Message, Pill, Row, Screen, SectionTitle, TextAction, Txt } from '../../ui/kit';
import { WhoOwes } from '../../ui/WhoOwes';
import { Avatar, HomeLine, TabTitle } from '../../ui/parts';

export default function BillsScreen() {
  const { snapshot, me } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const [lastMonth, setLastMonth] = useState(false);
  if (!snapshot || !me) return null;

  const now = today();
  if (!snapshot.billsReady) {
    return (
      <Screen>
        <TabTitle size={26}>Bills & expenses</TabTitle>
        <Message title="Almost ready" body="Bills need the newest database rules. Whoever set up nook can publish them in Firebase, under Firestore Database → Rules." />
      </Screen>
    );
  }

  const name = (id: string | null) => (id === null ? 'Nobody named' : id === me ? 'You' : snapshot.members.find((m) => m.userId === id)?.displayName ?? 'Someone who left');
  const start = lastMonth ? monthStart(addDays(monthStart(now), -1)) : monthStart(now);
  const month = monthSpending(snapshot.expenses, start.slice(0, 7), snapshot.upkeep);
  const dueSoon = billsDueSoon(snapshot.bills, now).length;
  // Soonest first; paid one-offs last.
  const bills = [...snapshot.bills].sort((a, b) => (a.nextDue ?? '9999').localeCompare(b.nextDue ?? '9999'));

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <TabTitle size={26}>Bills & expenses</TabTitle>
        <HomeLine detail={dueSoon ? `${dueSoon} due this week` : 'nothing due this week'} />
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle right={<AddPill label="Add bill" onPress={() => router.push('/add-bill')} />}>Bills</SectionTitle>
        <Card>
          {bills.length === 0 ? (
            <Row><Txt size={14} color={c.muted}>Add what your home pays, like rent, internet and electricity. nook reminds whoever pays it.</Txt></Row>
          ) : (
            bills.map((b, i) => (
              <View key={b.id}>
                {i > 0 ? <Divider /> : null}
                <BillLine bill={b} payer={b.payerId ? name(b.payerId) : 'Anyone'} on={now} />
              </View>
            ))
          )}
        </Card>
        {bills.length ? <TextAction label="See them on the calendar" onPress={() => router.navigate('/chores?view=calendar')} /> : null}
      </View>

      <WhoOwes />

      <View style={{ gap: 8 }}>
        <SectionTitle right={<AddPill label="Add expense" onPress={() => router.push('/add-expense')} />}>Spending</SectionTitle>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill compact label="This month" selected={!lastMonth} onPress={() => setLastMonth(false)} />
          <Pill compact label="Last month" selected={lastMonth} onPress={() => setLastMonth(true)} />
        </View>
        <Card innerStyle={{ padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <Txt variant="bold" size={14} color={c.muted}>{formatMonthYear(start)}</Txt>
            <Txt variant="head" size={28}>{formatMoney(month.total)}</Txt>
          </View>
          {month.people.map((p) => (
            <View key={p.userId ?? 'nobody'} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar name={name(p.userId)} index={Math.max(0, snapshot.members.findIndex((m) => m.userId === p.userId))} size={28} />
              <Txt variant="heavy" size={15} style={{ flex: 1 }}>{p.userId === null ? 'Nobody named' : p.userId === me ? 'You paid' : `${name(p.userId)} paid`}</Txt>
              <Txt variant="heavy" size={15}>{formatMoney(p.cents)}</Txt>
            </View>
          ))}
        </Card>
        <Card>
          {month.list.length === 0 ? (
            <Row><Txt size={14} color={c.muted}>Nothing recorded. Paid bills and upkeep costs show up here too.</Txt></Row>
          ) : (
            month.list.map((e, i) => (
              <View key={e.key}>
                {i > 0 ? <Divider /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${e.title}, ${formatMoney(e.amountCents)}`}
                  onPress={() => router.push(e.recordId ? `/upkeep-done?id=${encodeURIComponent(e.id)}&record=${encodeURIComponent(e.recordId)}` : `/add-expense?id=${encodeURIComponent(e.id)}`)}
                >
                  <Row>
                    <View style={{ flex: 1 }}>
                      <Txt variant="heavy" size={15}>{e.title}</Txt>
                      <Txt size={13} color={c.muted}>{`${name(e.paidBy)} · ${formatShortDay(e.paidOn)}${e.kind === 'expense' ? '' : ` · ${e.kind}`}`}</Txt>
                    </View>
                    <Txt variant="heavy" size={15}>{formatMoney(e.amountCents)}</Txt>
                    <Txt variant="heavy" size={14} color={c.link}>Edit</Txt>
                  </Row>
                </Pressable>
              </View>
            ))
          )}
        </Card>
      </View>
    </Screen>
  );
}
