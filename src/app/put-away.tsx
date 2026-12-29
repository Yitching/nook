import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { ListItem, NewItem } from '../data/types';
import { addDays, formatDay, formatShortDay, parseUserDate, today } from '../lib/dates';
import { haveAlready } from '../lib/have';
import { guessPlace } from '../lib/putAway';
import { asSeparate, countOf, separateByDefault } from '../lib/separate';
import { useTheme } from '../theme/ThemeProvider';
import { DateField, FOOD_DATES } from '../ui/DateField';
import { FormHeader } from '../ui/FormHeader';
import { AddBar, Button, Card, Divider, Message, Pill, Row, Screen, Toggle, Txt } from '../ui/kit';
import { SeparateRow } from '../ui/SeparateRow';
import { useDo } from '../ui/Toast';
import { useDiscardGuard } from '../ui/useDiscardGuard';

type Choice = { keep: boolean; locationId: string | null; dateText: string; separate?: boolean };

/** Moves what's in the trolley into Stock, and clears it off the shopping list. */
export default function PutAwayScreen() {
  const { snapshot, activeHome } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const change = useDo();
  const [lines] = useState<ListItem[]>(() => snapshot?.listItems.filter((l) => l.checked) ?? []);
  const [choices, setChoices] = useState<Record<string, Choice>>(() =>
    Object.fromEntries(lines.map((l) => [l.id, { ...guessPlace(l.name, snapshot!.items, snapshot!.locations), dateText: '' }])),
  );
  const [start] = useState(choices);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/lists'));
  const { requestClose, leave, discardSheet } = useDiscardGuard(JSON.stringify(choices) !== JSON.stringify(start), close, 'What you’ve chosen here will be lost. Your shopping stays on the list.');
  if (!snapshot || !activeHome) return null;

  const homeId = activeHome.id;
  const kept = lines.filter((l) => choices[l.id].keep);
  const separate = (l: ListItem) => choices[l.id].separate ?? separateByDefault(l.name, l.quantity);
  const total = kept.reduce((n, l) => n + (separate(l) ? countOf(l.quantity)?.count ?? 1 : 1), 0);
  const bad = (id: string) => !!choices[id].dateText.trim() && !parseUserDate(choices[id].dateText);
  // Things in the fridge go off first, so their dates are one tap away.
  const kindOf = (id: string | null) => snapshot.locations.find((x) => x.id === id)?.kind;
  const set = (id: string, patch: Partial<Choice>) => setChoices((all) => ({ ...all, [id]: { ...all[id], ...patch } }));

  const save = async () => {
    const wrong = kept.find((l) => bad(l.id));
    if (wrong) {
      setOpen(wrong.id);
      return;
    }
    setBusy(true);
    const ok = await change(
      async (b) => {
        const items = kept.flatMap((l) => {
          const { locationId, dateText } = choices[l.id];
          const item: NewItem = { name: l.name, quantity: l.quantity, locationId, expiryDate: parseUserDate(dateText), openedOn: null, daysGoodAfterOpening: null, private: false };
          return separate(l) ? asSeparate(item) : [item];
        });
        return b.putAway(homeId, items, lines.map((l) => l.id));
      },
      kept.length ? `${total === 1 ? kept[0].name : `${total} things`} added to Stock.` : 'Shopping cleared.',
      async (b, ids) => {
        await b.undoPutAway(homeId, ids, lines.map((l) => l.id));
      },
    );
    setBusy(false);
    if (ok) leave();
  };

  if (!lines.length) {
    return (
      <Screen>
        <FormHeader title="Put shopping away" onClose={close} />
        <Message title="Nothing in the trolley" body="Tick things off the shopping list as you buy them, then put them away here." action={<Button label="Back to the list" onPress={close} />} />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen>
        <FormHeader title="Put shopping away" onClose={requestClose} />
        <Txt size={15} color={c.muted}>Switch off anything you don’t want in Stock.</Txt>
        <Card>
          {lines.map((l, i) => {
            const { keep, locationId, dateText } = choices[l.id];
            const date = parseUserDate(dateText);
            const place = snapshot.locations.find((x) => x.id === locationId)?.name ?? 'No place';
            const about = keep ? `${place} · ${date ? `use by ${formatShortDay(date)}` : 'add a date'}` : 'Not going into Stock';
            const expanded = keep && open === l.id;
            const n = countOf(l.quantity);
            const have = keep ? haveAlready(l.name, snapshot.items) : null;
            return (
              <View key={l.id}>
                {i > 0 ? <Divider /> : null}
                <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${l.name}, ${about}. ${have ? `${have}. ` : ''}${keep ? 'Change place or date' : 'Add to Stock'}`}
                    aria-expanded={expanded}
                    onPress={() => {
                      if (!keep) set(l.id, { keep: true });
                      setOpen(expanded ? null : l.id);
                    }}
                    style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120, minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}
                  >
                    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 90 }}>
                    <Txt variant="heavy" size={16}>{l.name}{l.quantity ? <Txt size={15} color={c.muted}>{`  ${l.quantity}`}</Txt> : null}</Txt>
                    <Txt variant="bold" size={14} color={c.muted}>{about}</Txt>
                    {have ? <Txt size={13} color={c.warmInk}>{have}</Txt> : null}
                    </View>
                    {keep ? <Txt variant="heavy" size={14} color={c.link}>{expanded ? 'Done' : 'Change'}</Txt> : null}
                  </Pressable>
                  <Toggle label={`Add ${l.name} to Stock`} value={keep} onChange={(v) => set(l.id, { keep: v })} />
                </Row>
                {keep && !expanded && kindOf(locationId) === 'fridge' ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingBottom: 12 }}>
                    {FOOD_DATES.slice(0, 3).map((q) => {
                      const day = addDays(today(), q.days);
                      const on = date === day;
                      return <Pill key={q.days} compact label={q.label} name={`${l.name}, use by ${q.label} from now`} selected={on} onPress={() => set(l.id, { dateText: on ? '' : formatDay(day) })} />;
                    })}
                  </View>
                ) : null}
                {keep && n ? (
                  <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
                    <SeparateRow name={l.name} count={n.count} value={separate(l)} onChange={(v) => set(l.id, { separate: v })} />
                  </View>
                ) : null}
                {expanded ? (
                  <View style={{ gap: 12, paddingHorizontal: 14, paddingBottom: 14 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {snapshot.locations.map((x) => (
                        <Pill key={x.id} compact label={x.name} selected={locationId === x.id} onPress={() => set(l.id, { locationId: x.id })} />
                      ))}
                    </View>
                    <DateField label="Use by (optional)" value={dateText} onChangeText={(v) => set(l.id, { dateText: v })} bad={bad(l.id)} quick={FOOD_DATES} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
      </Screen>
      {discardSheet}
      <AddBar label={kept.length ? `Add ${total} ${total === 1 ? 'item' : 'items'} to Stock` : 'Clear ticked'} busy={busy} bottom={14} onPress={save} />
    </View>
  );
}
