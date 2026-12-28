import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import type { Backend } from '../../data/backend';
import { useNook } from '../../data/NookProvider';
import type { ListItem } from '../../data/types';
import { useTheme } from '../../theme/ThemeProvider';
import { readList } from '../../lib/shopping';
import { Icon, Mascot } from '../../ui/art';
import { Button, Card, Divider, Field, Pill, Row, Screen, SectionTitle, TextAction, Txt } from '../../ui/kit';
import { HomeLine } from '../../ui/parts';
import { Sheet } from '../../ui/Sheet';
import { useDo, useToast } from '../../ui/Toast';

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
        .filter((i) => i.status !== 'active' && i.visibility === 'shared')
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
    const ok = fresh.length
      ? await change(
          async (b) => {
            const ids: string[] = [];
            for (const w of fresh) ids.push(await b.addListItem(homeId, w.name, w.quantity));
            return ids;
          },
          `${fresh.length === 1 ? fresh[0].name : `${fresh.length} things`} added. ${already}`.trim(),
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

  const putBack = async (b: Backend, lines: ListItem[]) => {
    for (const l of lines) {
      const id = await b.addListItem(homeId, l.name, l.quantity);
      if (l.checked) await b.setListItemChecked(homeId, id, true);
    }
  };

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

  const line = (l: ListItem, i: number) => (
    <View key={l.id}>
      {i > 0 ? <Divider /> : null}
      <Row>
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={l.checked}
          accessibilityLabel={`${l.name}${l.quantity ? `, ${l.quantity}` : ''}`}
          onPress={() => change((b) => b.setListItemChecked(homeId, l.id, !l.checked))}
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
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minHeight: 44 }}
        >
          <View style={{ flex: 1 }}>
            <Txt variant="heavy" size={15} color={l.checked ? c.muted : c.ink} style={l.checked ? { textDecorationLine: 'line-through' } : null}>
              {l.name}
              {l.quantity ? <Txt size={15} color={c.muted}>{`  ${l.quantity}`}</Txt> : null}
            </Txt>
            <Txt size={13} color={c.muted}>{`Added by ${who(l.addedBy)}`}</Txt>
          </View>
          {width >= 280 ? <Txt variant="heavy" size={14} color={c.link}>Edit</Txt> : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${l.name}`}
          onPress={() => change((b) => b.deleteListItem(homeId, l.id), `${l.name} removed.`, (b) => putBack(b, [l]))}
          style={{ width: 48, height: 48, marginVertical: -4, marginRight: -12, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={19} color={c.ink} />
        </Pressable>
      </Row>
    </View>
  );

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <Txt variant="head" size={32} accessibilityRole="header">Shopping list</Txt>
        <HomeLine detail={`${toBuy.length} to buy`} />
      </View>

      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field
            ref={nameField}
            value={name}
            onChangeText={(v) => { setName(v); setAddError(null); }}
            error={addError}
            blurOnSubmit={false}
            placeholder="Add milk, bread, dish soap…"
            accessibilityLabel="Add to the shopping list"
            maxLength={300}
            returnKeyType="done"
            onSubmitEditing={() => add()}
          />
        </View>
        <View style={{ width: 84 }}>
          <Field value={quantity} onChangeText={setQuantity} placeholder="Qty" accessibilityLabel="How many" maxLength={30} onSubmitEditing={() => add()} />
        </View>
      </View>
      <Button label="Add to list" busy={adding} onPress={() => add()} />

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
            right={
              <TextAction
                label="Clear ticked"
                onPress={() => change((b) => b.clearCheckedListItems(homeId), `${inTrolley.length} ${inTrolley.length === 1 ? 'thing' : 'things'} cleared.`, (b) => putBack(b, inTrolley))}
              />
            }
          >
            In the trolley
          </SectionTitle>
          <Card>{inTrolley.map(line)}</Card>
          <Button label="Put away into Stock" onPress={() => router.push('/put-away')} />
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
