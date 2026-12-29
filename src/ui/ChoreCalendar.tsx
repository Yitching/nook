import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { choreTitle, personWho, type TodayChore } from '../data/derive';
import type { HomeSnapshot } from '../data/types';
import { monthDone, monthEntries, type CalendarEntry } from '../lib/calendar';
import { repeatLabel } from '../lib/chores';
import { addDays, addMonths, formatDay, formatMonthYear, formatShortDay, monthGrid, today, type DateOnly } from '../lib/dates';
import { billAmountLabel } from '../lib/bills';
import { formatMoney } from '../lib/money';
import { monthStart } from '../lib/progress';
import { useTheme } from '../theme/ThemeProvider';
import { ChoreLine } from './ChoreLine';
import { Icon } from './art';
import { BillLine } from './BillLine';
import { AddPill, Card, Chip, Divider, Row, SectionTitle, Txt } from './kit';
import { UpkeepLine } from './UpkeepLine';
import { useToggleChore } from './useToggleChore';

type Kind = CalendarEntry['kind'] | 'daily';
/** Daily chores get a lighter mark, so they don't drown out everything else. */
const markOf = (e: CalendarEntry): Kind => (e.kind === 'chore' && e.daily ? 'daily' : e.kind);
const KINDS: { kind: Kind; label: string; count(n: number): string }[] = [
  { kind: 'chore', label: 'Chore', count: (n) => (n === 1 ? '1 chore' : `${n} chores`) },
  { kind: 'daily', label: 'Daily chore', count: (n) => (n === 1 ? '1 daily chore' : `${n} daily chores`) },
  { kind: 'upkeep', label: 'Upkeep', count: (n) => `${n} upkeep` },
  { kind: 'bill', label: 'Bill', count: (n) => (n === 1 ? '1 bill' : `${n} bills`) },
  { kind: 'warranty', label: 'Warranty ends', count: (n) => (n === 1 ? '1 warranty ends' : `${n} warranties end`) },
];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A different shape for each kind, so colour isn't the only clue. */
function Mark({ kind }: { kind: Kind }) {
  const c = useTheme().theme.colors;
  if (kind === 'chore') return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary }} />;
  if (kind === 'daily') return <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: c.primary }} />;
  if (kind === 'upkeep') return <View style={{ width: 7, height: 7, backgroundColor: c.warmInk, transform: [{ rotate: '45deg' }] }} />;
  if (kind === 'bill') return <View style={{ width: 10, height: 5, borderRadius: 1.5, backgroundColor: c.ink }} />;
  return <View style={{ width: 8, height: 8, borderWidth: 2, borderColor: c.danger }} />;
}

/** The month's chores, upkeep, bills and warranties, with the picked day's written out below. */
export function ChoreCalendar({ snapshot, me, due, name }: { snapshot: HomeSnapshot; me: string; due: TodayChore[]; name(id: string | null): string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const now = today();
  const toggleChore = useToggleChore();
  const [picked, setPicked] = useState<DateOnly>(now);
  const days = useMemo(() => monthEntries(snapshot.chores, snapshot.upkeep, picked, now, snapshot.bills), [snapshot, picked, now]);
  const doneDays = useMemo(() => monthDone(snapshot, picked), [snapshot, picked]);
  const historyFrom = monthStart(addDays(monthStart(now), -1));
  const step = (months: number) => {
    const first = addMonths(`${picked.slice(0, 8)}01`, months);
    setPicked(first.slice(0, 7) === now.slice(0, 7) ? now : first);
  };
  const arrow = (label: string, months: number, text: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => step(months)} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}>
      <Txt variant="heavy" size={24} color={c.link}>{text}</Txt>
    </Pressable>
  );

  const entries = days.get(picked) ?? [];
  const isToday = picked === now;
  const edit = (id: string) => router.push(`/add-chore?id=${encodeURIComponent(id)}`);
  // Today's chores can be ticked off, and include the ones already done.
  const rows = [
    ...(isToday
      ? due.map((d) => (
          <ChoreLine
            key={d.chore.id}
            row={d}
            open={{ label: `Edit ${d.chore.title}`, icon: 'pencil', onPress: () => edit(d.chore.id) }}
            who={`${name(d.chore.assigneeId)} · ${repeatLabel(d.chore.repeatEveryDays).toLowerCase()}`}
            onToggle={() => toggleChore(d)}
          />
        ))
      : entries.filter((e) => e.kind === 'chore').map((e) => {
          const chore = snapshot.chores.find((ch) => ch.id === e.id)!;
          const who = `${name(chore.assigneeId)} · ${repeatLabel(chore.repeatEveryDays).toLowerCase()}`;
          return (
            <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`Edit ${chore.title}, ${who}${e.expected ? ', expected' : ''}`} onPress={() => edit(e.id)}>
              <Row>
                <View style={{ flex: 1, minHeight: 36, justifyContent: 'center' }}>
                  <Txt variant="heavy" size={15}>{chore.title}</Txt>
                  <Txt size={13} color={c.muted}>{who}</Txt>
                </View>
                {e.expected ? <Chip label="Expected" tone="none" /> : null}
                <Txt variant="heavy" size={14} color={c.link}>Edit</Txt>
              </Row>
            </Pressable>
          );
        })),
    ...entries.filter((e) => e.kind === 'bill').map((e) => {
      const bill = snapshot.bills.find((b) => b.id === e.id)!;
      const about = `${billAmountLabel(bill)} · ${name(bill.payerId)}`;
      return e.expected ? (
        <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`Edit ${bill.title}, ${about}, expected`} onPress={() => router.push(`/add-bill?id=${encodeURIComponent(e.id)}`)}>
          <Row>
            <View style={{ flex: 1, minHeight: 36, justifyContent: 'center' }}>
              <Txt variant="heavy" size={15}>{bill.title}</Txt>
              <Txt size={13} color={c.muted}>{about}</Txt>
            </View>
            <Chip label="Expected" tone="none" />
            <Txt variant="heavy" size={14} color={c.link}>Edit</Txt>
          </Row>
        </Pressable>
      ) : <BillLine key={e.id} bill={bill} payer={name(bill.payerId)} on={now} />;
    }),
    ...entries.filter((e) => e.kind !== 'chore' && e.kind !== 'bill').map((e) => <UpkeepLine key={e.id} upkeep={snapshot.upkeep.find((u) => u.id === e.id)!} expected={e.expected} />),
  ];
  // Days gone by show what was done. Today's chores are above already, ticked.
  const done = (doneDays.get(picked) ?? []).filter((d) => picked < now || d.kind !== 'chore');
  for (const d of done) {
    const paid = d.kind === 'bill' ? snapshot.expenses.find((e) => e.id === d.recordId)! : null;
    const title = paid ? paid.title : d.kind === 'chore' ? choreTitle(snapshot, d.id) : snapshot.upkeep.find((u) => u.id === d.id)!.title;
    const by = paid ? `${formatMoney(paid.amountCents)} · paid by ${personWho(snapshot, me, d.by)}` : d.by ? `Done by ${personWho(snapshot, me, d.by)}` : 'Done';
    const line = (
      <Row>
        <Icon name="check" size={18} color={c.link} strokeWidth={2.8} />
        <View style={{ flex: 1, minHeight: 36, justifyContent: 'center' }}>
          <Txt variant="heavy" size={15}>{title}</Txt>
          <Txt size={13} color={c.muted}>{by}</Txt>
        </View>
        {d.recordId ? <Txt variant="heavy" size={14} color={c.link}>Edit</Txt> : null}
      </Row>
    );
    rows.push(
      d.recordId ? (
        <Pressable key={d.key} accessibilityRole="button" accessibilityLabel={`Edit ${title}, ${by}`} onPress={() => router.push(paid ? `/add-expense?id=${encodeURIComponent(paid.id)}` : `/upkeep-done?id=${encodeURIComponent(d.id)}&record=${encodeURIComponent(d.recordId!)}`)}>
          {line}
        </Pressable>
      ) : (
        <View key={d.key}>{line}</View>
      ),
    );
  }
  const nothing = picked >= now ? (isToday ? 'Nothing due today.' : 'Nothing due this day.') : picked < historyFrom ? `Chores are kept here from ${formatShortDay(historyFrom)}.` : 'Nothing was ticked off.';
  const onDay = picked > now ? `?date=${picked}` : '';

  return (
    <>
      <Card innerStyle={{ paddingHorizontal: 4, paddingVertical: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {arrow('Previous month', -1, '‹')}
          <Txt variant="head" size={18} style={{ flex: 1, textAlign: 'center' }} accessibilityLiveRegion="polite">{formatMonthYear(picked)}</Txt>
          {arrow('Next month', 1, '›')}
        </View>
        <View aria-hidden style={{ flexDirection: 'row' }}>
          {WEEKDAYS.map((d) => <Txt key={d} variant="bold" size={13} color={c.muted} numberOfLines={1} style={{ flex: 1, textAlign: 'center', paddingVertical: 4 }}>{d}</Txt>)}
        </View>
        {monthGrid(picked).map((week, i) => (
          <View key={i} style={{ flexDirection: 'row' }}>
            {week.map((d, j) => {
              if (!d) return <View key={j} style={{ flex: 1 }} />;
              const on = d === picked;
              const marked = days.get(d) ?? [];
              const doneCount = d < now ? (doneDays.get(d) ?? []).length : 0;
              const kinds = KINDS.map((k) => ({ ...k, n: marked.filter((e) => markOf(e) === k.kind).length })).filter((k) => k.n);
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityLabel={[d === now ? `Today, ${formatDay(d)}` : formatDay(d), ...kinds.map((k) => k.count(k.n)), ...(doneCount ? [`${doneCount} done`] : [])].join(', ')}
                  aria-pressed={on}
                  onPress={() => setPicked(d)}
                  style={{ flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 4 }}
                >
                  <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primary : 'transparent', borderWidth: d === now && !on ? 2 : 0, borderColor: c.primary }}>
                    <Txt variant={d === now ? 'heavy' : 'bold'} size={15} color={on ? c.onPrimary : d < now ? c.muted : c.ink}>{Number(d.slice(8))}</Txt>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 2, height: 9, alignItems: 'center' }}>{kinds.slice(0, 4).map((k) => <Mark key={k.kind} kind={k.kind} />)}{doneCount ? <Icon name="check" size={11} color={c.link} strokeWidth={3.4} /> : null}</View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 2, paddingTop: 8, paddingBottom: 4 }}>
          {KINDS.filter((k) => k.kind !== 'bill' || snapshot.bills.length > 0).filter((k) => k.kind !== 'daily' || snapshot.chores.some((ch) => ch.repeatEveryDays === 1 && ch.nextDue)).map((k) => (
            <View key={k.kind} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Mark kind={k.kind} />
              <Txt size={13} color={c.muted}>{k.label}</Txt>
            </View>
          ))}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="check" size={11} color={c.link} strokeWidth={3.4} />
            <Txt size={13} color={c.muted}>Done</Txt>
          </View>
        </View>
      </Card>

      <View style={{ gap: 8 }}>
        <SectionTitle>{isToday ? 'Today' : formatShortDay(picked)}</SectionTitle>
        <Card>
          {rows.length === 0 ? (
            <Row><Txt size={14} color={c.muted}>{nothing}</Txt></Row>
          ) : (
            rows.map((row, i) => (
              <View key={row.key}>
                {i > 0 ? <Divider /> : null}
                {row}
              </View>
            ))
          )}
        </Card>
        {entries.some((e) => e.expected) ? <Txt size={13} color={c.muted}>Expected dates move if the job is done early or late.</Txt> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
          <AddPill label="Add chore" onPress={() => router.push(`/add-chore${onDay}`)} />
          <AddPill label="Add upkeep" onPress={() => router.push(`/add-upkeep${onDay}`)} />
          {snapshot.billsReady ? <AddPill label="Add bill" onPress={() => router.push(`/add-bill${onDay}`)} /> : null}
        </View>
      </View>
    </>
  );
}
