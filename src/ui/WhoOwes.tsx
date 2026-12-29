import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { personWho } from '../data/derive';
import { useNook } from '../data/NookProvider';
import { formatShortDay } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { balances, debts, shares } from '../lib/split';
import { useTheme } from '../theme/ThemeProvider';
import { Card, Divider, Row, SectionTitle, TextAction, Txt } from './kit';
import { useDo } from './Toast';

const upper = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

/** In homes that split costs: who owes whom, settling up, and how it adds up. */
export function WhoOwes() {
  const { snapshot, me, activeHome } = useNook();
  const c = useTheme().theme.colors;
  const change = useDo();
  const [open, setOpen] = useState(false);
  const owed = useMemo(() => (snapshot ? debts(balances(snapshot.openSplits, snapshot.settlements.filter((p) => !p.settledBy))) : []), [snapshot]);
  if (!snapshot?.splitCosts || !activeHome || (snapshot.members.length < 2 && !owed.length)) return null;

  const who = (id: string) => personWho(snapshot, me, id);
  const owes = (from: string, to: string) => `${from === me ? 'You owe' : `${upper(who(from))} owes`} ${who(to)}`;
  const lines = [
    ...snapshot.openSplits.map((e) => {
      const share = me ? shares(e.amountCents, e.splitWith ?? []).get(me) ?? 0 : 0;
      const mine = e.paidBy === me ? e.amountCents - share : -share;
      const people = (e.splitWith ?? []).map((id) => who(id));
      return {
        id: e.id, on: e.paidOn, title: e.title, about: `${upper(who(e.paidBy))} paid ${formatMoney(e.amountCents)} · for ${people.length > 3 ? `${people.length} people` : people.join(', ')} · ${formatShortDay(e.paidOn)}`,
        mine, edit: () => router.push(`/add-expense?id=${encodeURIComponent(e.id)}`), remove: null as (() => void) | null,
      };
    }),
    ...snapshot.settlements.map((p) => ({
      id: p.id, on: p.paidOn, title: `${upper(who(p.from))} paid ${who(p.to)} back`, about: `${formatMoney(p.amountCents)} · ${formatShortDay(p.paidOn)}${p.settledBy ? ' · all settled' : ''}`,
      mine: 0, edit: null, remove: () => void change((b) => b.undoSettleUp(activeHome.id, p.id), 'Payback removed. What it settled is owed again.'),
    })),
  ].sort((a, b) => b.on.localeCompare(a.on));

  const row = (l: (typeof lines)[number]) => (
    <Row>
      <View style={{ flex: 1 }}>
        <Txt variant="heavy" size={15}>{l.title}</Txt>
        <Txt size={13} color={c.muted}>{l.about}</Txt>
      </View>
      {l.mine ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Txt variant="heavy" size={15}>{formatMoney(Math.abs(l.mine))}</Txt>
          <Txt size={13} color={c.muted}>{l.mine > 0 ? 'owed to you' : 'you owe'}</Txt>
        </View>
      ) : null}
      {l.remove ? <TextAction label="Remove" name={`Remove: ${l.title}, ${l.about}`} onPress={l.remove} /> : null}
    </Row>
  );

  return (
    <View style={{ gap: 8 }}>
      <SectionTitle right={lines.length ? <TextAction label={open ? 'Hide' : 'How it adds up'} onPress={() => setOpen(!open)} /> : undefined}>Who owes whom</SectionTitle>
      <Card>
        {owed.length === 0 ? (
          <Row><Txt size={14} color={c.muted}>{lines.length ? 'You’re all square.' : 'You’re all square. Expenses and bills you add from now on can be split.'}</Txt></Row>
        ) : (
          owed.map((d, i) => (
            <View key={`${d.from} ${d.to}`}>
              {i > 0 ? <Divider /> : null}
              <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120, gap: 1 }}>
                  <Txt variant="heavy" size={15}>{owes(d.from, d.to)}</Txt>
                  <Txt variant="head" size={20}>{formatMoney(d.cents)}</Txt>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Settle up. ${owes(d.from, d.to)} ${formatMoney(d.cents)}`}
                  onPress={() => router.push(`/settle-up?from=${encodeURIComponent(d.from)}&to=${encodeURIComponent(d.to)}`)}
                  style={{ minHeight: 48, paddingHorizontal: 16, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.soft }}
                >
                  <Txt variant="heavy" size={15}>Settle up</Txt>
                </Pressable>
              </Row>
            </View>
          ))
        )}
      </Card>
      {open && lines.length ? (
        <Card>
          {lines.map((l, i) => (
            <View key={l.id}>
              {i > 0 ? <Divider /> : null}
              {l.edit ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${l.title}, ${l.about}`} onPress={l.edit}>{row(l)}</Pressable>
              ) : row(l)}
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}
