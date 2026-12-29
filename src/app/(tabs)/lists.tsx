import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { useNook } from '../../data/NookProvider';
import type { ListItem } from '../../data/types';
import { useTheme } from '../../theme/ThemeProvider';
import { haveAlready } from '../../lib/have';
import { guessPlace } from '../../lib/putAway';
import { readList } from '../../lib/shopping';
import { Icon, Mascot } from '../../ui/art';
import { Button, Card, Divider, Field, Pill, Row, Screen, SectionTitle, TextAction, Txt } from '../../ui/kit';
import { Hint } from '../../ui/Hint';
import { HomeLine, TabTitle } from '../../ui/parts';
import { Sheet } from '../../ui/Sheet';
import { useDo, useToast } from '../../ui/Toast';
import { useBigText } from '../../ui/useBigText';

/** Things finished this month that aren't on the list yet: quick to add back. */
function suggestions(finished: string[], onList: ListItem[]): string[] {
  const listed = new Set(onList.filter((l) => !l.checked).map((l) => l.name.trim().toLowerCase()));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of finished) {
    const key = name.trim().toLowerCase();
    if (listed.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out.slice(0, 10);
}

export default function ListsScreen() {
  const { snapshot, me, activeHome, act } = useNook();
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const { width } = useWindowDimensions();
  const { big, probe } = useBigText();
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const change = useDo();
  const toast = useToast();
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const { add: addNow } = useLocalSearchParams<{ add?: string }>();
  useEffect(() => {
    if (addNow) nameField.current?.focus();
  }, [addNow]);
  const [editing, setEditing] = useState<{ id: string; name: string; quantity: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const finishedNames = useMemo(
    () =>
      (snapshot?.items ?? [])
        .filter((i) => i.status === 'used' && i.visibility === 'shared' && !/leftover/i.test(i.name))
        .sort((a, b) => ((a.finishedOn ?? '') < (b.finishedOn ?? '') ? 1 : -1))
        .map((i) => i.name),
    [snapshot],
  );
  if (!snapshot || !activeHome) return null;

  const homeId = activeHome.id;
  const toBuy = snapshot.listItems.filter((l) => !l.checked);
  const inTrolley = snapshot.listItems.filter((l) => l.checked);
  const ideas = suggestions(finishedNames, snapshot.listItems);
  const who = (id: string | null) => (id === me ? 'you' : snapshot.members.find((m) => m.userId === id)?.displayName ?? 'someone');

  /** Adds what's typed: one thing, or several split by commas or new lines. */
  const add = async (text = name, qty = quantity) => {
    const wanted = readList(text, qty);
    nameField.current?.focus();
    if (!wanted.length) return setAddError('Type something to buy first.');
    setAddError(null);
    setAdding(true);
    const have = new Map(toBuy.map((l) => [l.name.trim().toLowerCase(), l]));
    const fresh = wanted.filter((w) => !have.has(w.name.toLowerCase()));
    const repeats = wanted.filter((w) => have.has(w.name.toLowerCase())).map((w) => w.name);
    const already = repeats.length ? `${repeats.join(', ')} ${repeats.length === 1 ? 'is' : 'are'} already on the list.` : '';
    const stocked = fresh.length === 1 ? haveAlready(fresh[0].name, snapshot.items) : null;
    const ok = fresh.length
      ? await change(
          async (b) => {
            const ids: string[] = [];
            for (const w of fresh) ids.push(await b.addListItem(homeId, w.name, w.quantity));
            return ids;
          },
          `${fresh.length === 1 ? `${fresh[0].name}${fresh[0].quantity ? ` (${fresh[0].quantity})` : ''}` : `${fresh.length} things`} added. ${stocked ? `${stocked}. ` : ''}${already}`.trim(),
          async (b, ids) => {
            for (const id of ids) await b.deleteListItem(homeId, id);
          },
        )
      : true;
    if (!fresh.length) toast({ text: already });
    if (ok && text === name) {
      setName('');
      setQuantity('');
    }
    setAdding(false);
  };

  const remove = (lines: ListItem[], said: string) => {
    const ids = lines.map((l) => l.id);
    return change((b) => b.removeListItems(homeId, ids), said, (b) => b.restoreListItems(homeId, ids));
  };
  const clear = () => remove(inTrolley, `${inTrolley.length} ${inTrolley.length === 1 ? 'thing' : 'things'} cleared.`);
  const toKeep = inTrolley.filter((l) => guessPlace(l.name, snapshot.items, snapshot.locations).keep).length;

  const runEdit = async (change: Parameters<typeof act>[0]) => {
    setSaving(true);
    setEditError(null);
    try {
      await act(change);
      setEditing(null);
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };
  const saveEdit = () => {
    if (!editing?.name.trim() || saving) return;
    const { id, name: newName, quantity: newQuantity } = editing;
    runEdit((b) => b.updateListItem(homeId, id, newName, newQuantity || null));
  };

  const tick = async (l: ListItem, i: number) => {
    setAddError(null);
    await change((b) => b.setListItemChecked(homeId, l.id, !l.checked));
    if (Platform.OS !== 'web') return;
    // The line moves to the other list. Someone on a keyboard carries on where it was.
    setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const boxes = [...document.querySelectorAll<HTMLElement>('[role=checkbox]')].filter((b) => b.offsetParent && (b.getAttribute('aria-checked') === 'true') === l.checked);
      (boxes[i] ?? boxes[i - 1])?.focus({ preventScroll: true });
    }, 50);
  };

  const line = (l: ListItem, i: number) => {
    const have = l.checked ? null : haveAlready(l.name, snapshot.items);
    return (
    <View key={l.id}>
      {i > 0 ? <Divider /> : null}
      <Row style={width < 280 ? { flexWrap: 'wrap' } : null}>
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={l.checked}
          accessibilityLabel={`${l.name}${l.quantity ? `, ${l.quantity}` : ''}${have ? `. ${have}` : ''}`}
          onPress={() => tick(l, i)}
          style={{ minHeight: 48, minWidth: 56, marginVertical: -4, marginLeft: -14, marginRight: -12, paddingLeft: 14, justifyContent: 'center' }}
        >
          <View
            style={{
              width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: c.primary,
              backgroundColor: l.checked ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center',
            }}
          >
            {l.checked ? <Icon name="check" size={16} color={c.onPrimary} strokeWidth={3.2} /> : null}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${l.name}`}
          onPress={() => { setEditError(null); setEditing({ id: l.id, name: l.name, quantity: l.quantity ?? '' }); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexGrow: 1, flexShrink: 1, flexBasis: 60, minHeight: 44 }}
        >
          <View style={{ flex: 1 }}>
            <Txt variant="heavy" size={15} color={l.checked ? c.muted : c.ink} style={l.checked ? { textDecorationLine: 'line-through' } : null}>
              {l.name}
              {l.quantity ? <Txt size={15} color={c.muted}>{`  ${l.quantity}`}</Txt> : null}
            </Txt>
            <Txt size={13} color={c.muted}>{`Added by ${who(l.addedBy)}`}</Txt>
            {have ? <Txt variant="bold" size={13} color={c.warmInk}>{have}</Txt> : null}
          </View>
          {width >= 250 ? <Txt variant="heavy" size={14} color={c.link}>Edit</Txt> : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${l.name}`}
          onPress={() => remove([l], `${l.name} removed.`)}
          style={{ width: 48, height: 48, marginVertical: -4, marginRight: -12, marginLeft: 'auto', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={19} color={c.ink} />
        </Pressable>
      </Row>
    </View>
    );
  };

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <TabTitle>Shopping list</TabTitle>
        <HomeLine detail={`${toBuy.length} to buy`} />
      </View>

      <View style={{ flexDirection: big ? 'column' : 'row', gap: 8, alignItems: big ? 'stretch' : 'flex-start' }}>
        {probe}
        <View style={big ? null : { flex: 1 }}>
          <Field
            ref={nameField}
            value={name}
            onChangeText={(v) => { setName(v); setAddError(null); }}
            error={addError}
            blurOnSubmit={false}
            placeholder="Milk, bread, soap…"
            accessibilityLabel="Add to the shopping list"
            maxLength={300}
            returnKeyType="done"
            onSubmitEditing={() => add()}
          />
        </View>
        <View style={big ? null : { width: 112 }}>
          <Field value={quantity} onChangeText={setQuantity} placeholder="How many" accessibilityLabel="How many" maxLength={30} onSubmitEditing={() => add()} />
        </View>
      </View>
      <Button kind={toKeep && !toBuy.length && !name.trim() ? 'soft' : 'primary'} label="Add to list" busy={adding} onPress={() => add()} />

      {ideas.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Txt variant="heavy" size={14} color={c.muted}>Used up lately</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            {ideas.map((idea) => (
              <Pill key={idea} compact label={`+ ${idea}`} selected={false} onPress={() => add(idea, '')} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {toBuy.length > 0 ? (
        <View style={{ gap: 8 }}>
          <SectionTitle>To buy</SectionTitle>
          <Card>{toBuy.map(line)}</Card>
        </View>
      ) : inTrolley.length > 0 ? (
        <Txt size={15} color={c.muted}>Nothing left to buy.</Txt>
      ) : (
        <Card innerStyle={{ padding: 20, gap: 10, alignItems: 'center' }}>
          {fun ? <Mascot size={64} /> : <Icon name="cart" size={32} color={c.muted} />}
          <Txt variant="head" size={18} style={{ textAlign: 'center' }}>Nothing to buy</Txt>
          <Txt size={14} color={c.muted} style={{ textAlign: 'center' }}>
            Add things here, or tap “Used it up, buy again” on something in Stock.
          </Txt>
        </Card>
      )}

      {inTrolley.length > 0 ? (
        <View style={{ gap: 8 }}>
          <SectionTitle
            right={toKeep ? <TextAction label="Clear ticked" onPress={clear} /> : null}
          >
            In the trolley
          </SectionTitle>
          {toKeep ? <Hint id="put-away" text="Home from the shops? Put these into Stock in one go." /> : null}
          {toKeep ? <Button label="Put away into Stock" onPress={() => router.push('/put-away')} /> : <Button kind="soft" label="Clear ticked" onPress={clear} />}
          <Card>{inTrolley.map(line)}</Card>
        </View>
      ) : null}

      <Sheet visible={!!editing} onClose={() => setEditing(null)} title="Edit item">
        <Field
          label="Name"
          value={editing?.name ?? ''}
          onChangeText={(v) => setEditing((e) => (e ? { ...e, name: v } : e))}
          maxLength={80}
          returnKeyType="done"
          onSubmitEditing={saveEdit}
        />
        <Field
          label="Quantity (optional)"
          value={editing?.quantity ?? ''}
          onChangeText={(v) => setEditing((e) => (e ? { ...e, quantity: v } : e))}
          placeholder="2 packs, 500g…"
          maxLength={30}
          returnKeyType="done"
          onSubmitEditing={saveEdit}
        />
        {editError ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{editError}</Txt> : null}
        <Button label="Save" busy={saving} disabled={!editing?.name.trim()} onPress={saveEdit} />
      </Sheet>
    </Screen>
  );
}
