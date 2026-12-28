import { Link } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useNook } from '../../data/NookProvider';
import type { ListItem } from '../../data/types';
import { useTheme } from '../../theme/ThemeProvider';
import { Icon, Mascot } from '../../ui/art';
import { Button, Card, Divider, Field, Pill, Row, Screen, SectionTitle, Txt } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';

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
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  const run = async (change: Parameters<typeof act>[0]) => {
    setError(null);
    try {
      await act(change);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  const add = async (what = name, qty = quantity) => {
    if (!what.trim()) return;
    setAdding(true);
    await run((b) => b.addListItem(homeId, what, qty || null));
    setName('');
    setQuantity('');
    setAdding(false);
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
          accessibilityState={{ checked: l.checked }}
          accessibilityLabel={`${l.name}${l.quantity ? `, ${l.quantity}` : ''}`}
          onPress={() => run((b) => b.setListItemChecked(homeId, l.id, !l.checked))}
          hitSlop={8}
          style={{ minHeight: 44, justifyContent: 'center' }}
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
            <Txt size={12} color={c.muted}>{l.checked ? `Got by ${who(l.checkedBy)}` : `Added by ${who(l.addedBy)}`}</Txt>
          </View>
          <Icon name="pencil" size={16} color={c.muted} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${l.name}`}
          hitSlop={8}
          onPress={() => run((b) => b.deleteListItem(homeId, l.id))}
          style={{ padding: 6 }}
        >
          <Icon name="close" size={16} color={c.muted} />
        </Pressable>
      </Row>
    </View>
  );

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <Txt variant="head" size={32} accessibilityRole="header">Shopping list</Txt>
        <Link href="/homes">
          <Txt variant="heavy" size={14} color={c.muted}>{activeHome.name} · {toBuy.length} to buy ▾</Txt>
        </Link>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field
            value={name}
            onChangeText={setName}
            placeholder="Add milk, bread, dish soap…"
            accessibilityLabel="Add to the shopping list"
            maxLength={80}
            returnKeyType="done"
            onSubmitEditing={() => add()}
          />
        </View>
        <View style={{ width: 84 }}>
          <Field value={quantity} onChangeText={setQuantity} placeholder="Qty" accessibilityLabel="How many" maxLength={30} onSubmitEditing={() => add()} />
        </View>
      </View>
      <Button label="Add to list" busy={adding} disabled={!name.trim()} onPress={() => add()} />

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

      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}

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
            Add things here, or tick “add to the shopping list” when you use something up.
          </Txt>
        </Card>
      )}

      {inTrolley.length > 0 ? (
        <View style={{ gap: 8 }}>
          <SectionTitle
            right={
              <Pressable accessibilityRole="button" accessibilityLabel="Clear ticked items" onPress={() => run((b) => b.clearCheckedListItems(homeId))}>
                <Txt variant="bold" size={14} color={c.link}>Clear</Txt>
              </Pressable>
            }
          >
            In the trolley
          </SectionTitle>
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
