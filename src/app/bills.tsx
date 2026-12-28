import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { Bill } from '../data/types';
import { billAmountLabel, billDueLabel, monthSpending } from '../lib/bills';
import { addDays, daysBetween, formatMonthYear, formatShortDay, today } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { monthStart } from '../lib/progress';
import { repeatMonthsLabel } from '../lib/upkeep';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../ui/art';
import { FormHeader } from '../ui/FormHeader';
import { Card, Chip, Divider, Message, Pill, Row, Screen, SectionTitle, Txt } from '../ui/kit';
import { Avatar } from '../ui/parts';

export default function BillsScreen() {
  const { snapshot, me } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const [lastMonth, setLastMonth] = useState(false);
  if (!snapshot || !me) return null;

  const now = today();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!snapshot.billsReady) {
    return (
      <Screen>
        <FormHeader title="Bills & expenses" onClose={back} back />
        <Message title="Almost ready" body="Bills need the newest database rules. Whoever set up nook can publish them in Firebase, under Firestore Database → Rules." />
      </Screen>
    );
  }

  const name = (id: string) => (id === me ? 'You' : snapshot.members.find((m) => m.userId === id)?.displayName ?? 'Someone who left');
  const start = lastMonth ? monthStart(addDays(monthStart(now), -1)) : monthStart(now);
  const month = monthSpending(snapshot.expenses, start.slice(0, 7));
  // Soonest first; paid one-offs last.
  const bills = [...snapshot.bills].sort((a, b) => (a.nextDue ?? '9999').localeCompare(b.nextDue ?? '9999'));

  return (
    <Screen padBottom={40}>
      <FormHeader title="Bills & expenses" onClose={back} back />

      <View style={{ gap: 8 }}>
        <SectionTitle right={<AddLink href="/add-bill" label="Add a bill" />}>Bills</SectionTitle>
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
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle right={<AddLink href="/add-expense" label="Add an expense" />}>Spending</SectionTitle>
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
            <View key={p.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar name={name(p.userId)} index={Math.max(0, snapshot.members.findIndex((m) => m.userId === p.userId))} size={28} />
              <Txt variant="heavy" size={15} style={{ flex: 1 }}>{p.userId === me ? 'You paid' : `${name(p.userId)} paid`}</Txt>
              <Txt variant="heavy" size={15}>{formatMoney(p.cents)}</Txt>
            </View>
          ))}
        </Card>
        <Card>
          {month.list.length === 0 ? (
            <Row><Txt size={14} color={c.muted}>Nothing recorded. Paid bills show up here too.</Txt></Row>
          ) : (
            month.list.map((e, i) => (
              <View key={e.id}>
                {i > 0 ? <Divider /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${e.title}, ${formatMoney(e.amountCents)}`}
                  onPress={() => router.push(`/add-expense?id=${encodeURIComponent(e.id)}`)}
                >
                  <Row>
                    <View style={{ flex: 1 }}>
                      <Txt variant="heavy" size={15}>{e.title}</Txt>
                      <Txt size={12} color={c.muted}>{`${name(e.paidBy)} · ${formatShortDay(e.paidOn)}${e.billId ? ' · bill' : ''}`}</Txt>
                    </View>
                    <Txt variant="heavy" size={15}>{formatMoney(e.amountCents)}</Txt>
                    <Icon name="pencil" size={16} color={c.muted} />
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

function AddLink({ href, label }: { href: '/add-bill' | '/add-expense'; label: string }) {
  const { theme } = useTheme();
  return (
    <Link href={href} accessibilityLabel={label} style={{ paddingVertical: 4 }}>
      <Txt variant="heavy" size={14} color={theme.colors.link}>Add</Txt>
    </Link>
  );
}

function BillLine({ bill: b, payer, on }: { bill: Bill; payer: string; on: string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const days = b.nextDue ? daysBetween(on, b.nextDue) : null;
  const label = days === null ? 'Paid' : billDueLabel(days);
  const id = encodeURIComponent(b.id);
  return (
    <Row>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${b.title}, ${billAmountLabel(b)}, ${label}`} onPress={() => router.push(`/add-bill?id=${id}`)} style={{ flex: 1, gap: 2 }}>
        <Txt variant="heavy" size={15}>{b.title}</Txt>
        <Txt size={12} color={c.muted}>{`${billAmountLabel(b)} · ${payer} · ${repeatMonthsLabel(b.repeatEveryMonths).toLowerCase()}`}</Txt>
        <View style={{ marginTop: 3 }}>
          <Chip label={label} tone={days === null ? 'none' : days < 0 ? 'hot' : days <= 3 ? 'warm' : 'soft'} />
        </View>
      </Pressable>
      {days !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pay ${b.title}`}
          onPress={() => router.push(`/add-expense?bill=${id}`)}
          style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.soft }}
        >
          <Txt variant="heavy" size={14}>Pay</Txt>
        </Pressable>
      ) : null}
    </Row>
  );
}
