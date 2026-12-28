import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { stockRows, type StockRow } from '../../data/derive';
import { useNook } from '../../data/NookProvider';
import { formatDay, today } from '../../lib/dates';
import { useTheme } from '../../theme/ThemeProvider';
import { Icon } from '../../ui/art';
import { Button, Card, Divider, Field, Message, Pill, Screen, Toggle, Txt } from '../../ui/kit';
import { describeItem, ItemRow } from '../../ui/parts';
import { Sheet } from '../../ui/Sheet';

const GROUPS = [
  { key: 'expired', title: 'Expired', tone: 'hot' },
  { key: 'soon', title: 'This week', tone: 'warm' },
  { key: 'later', title: 'Later', tone: 'muted' },
  { key: 'undated', title: 'No date', tone: 'muted' },
] as const;

export default function StockScreen() {
  const { snapshot, activeHome, act } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const [location, setLocation] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [picked, setPickedRow] = useState<StockRow | null>(null);
  const [busy, setBusy] = useState(false);
  // The list is shared, so private things don't go on it unless you say so.
  const [addToList, setAddToList] = useState(true);
  const setPicked = (row: StockRow | null) => {
    setPickedRow(row);
    if (row) setAddToList(row.item.visibility === 'shared');
  };

  const rows = useMemo(() => (snapshot ? stockRows(snapshot, today()) : []), [snapshot]);
  if (!snapshot) return null;

  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => (!location || r.item.locationId === location) && (!q || r.item.name.toLowerCase().includes(q)));
  const finish = async (how: 'used' | 'binned' | 'delete') => {
    if (!picked) return;
    setBusy(true);
    try {
      const { homeId, id, name } = picked.item;
      const alreadyListed = snapshot.listItems.some((l) => !l.checked && l.name.trim().toLowerCase() === name.trim().toLowerCase());
      await act(async (b) => {
        if (how === 'delete') return b.deleteItem(homeId, id);
        await b.finishItem(homeId, id, how);
        if (addToList && !alreadyListed) await b.addListItem(homeId, name, null);
      });
      setPicked(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View style={{ gap: 2 }}>
          <Txt variant="head" size={32} accessibilityRole="header">Stock</Txt>
          <Link href="/homes">
            <Txt variant="heavy" size={14} color={c.muted}>{activeHome?.name} · {rows.length} {rows.length === 1 ? 'item' : 'items'} ▾</Txt>
          </Link>
        </View>

        <Field value={query} onChangeText={setQuery} placeholder="Search milk, sunscreen, rice…" label={undefined} accessibilityLabel="Search stock" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 6 }}>
          <Pill label="All" selected={location === null} onPress={() => setLocation(null)} />
          {snapshot.locations.map((l) => (
            <Pill key={l.id} label={l.name} selected={location === l.id} onPress={() => setLocation(l.id)} />
          ))}
        </ScrollView>

        {shown.length === 0 ? (
          <Message
            title={rows.length === 0 ? 'Nothing tracked yet' : 'Nothing matches'}
            body={rows.length === 0 ? 'Add the things in your fridge, freezer, pantry and bathroom, and nook will remind you before they go off.' : 'Try another search or location.'}
          />
        ) : (
          GROUPS.map((g) => {
            const list = shown.filter((r) => r.bucket === g.key);
            if (list.length === 0) return null;
            const color = theme.shape.borderWidth >= 2 || theme.dark ? c.ink : g.tone === 'hot' ? c.hotInk : g.tone === 'warm' ? c.warmInk : c.muted;
            return (
              <View key={g.key} style={{ gap: 8 }}>
                <Txt variant="head" size={17} color={color} accessibilityRole="header">{g.title}</Txt>
                <Card>
                  {list.map((r, i) => (
                    <View key={r.item.id}>
                      {i > 0 ? <Divider /> : null}
                      <ItemRow row={r} onPress={() => setPicked(r)} />
                    </View>
                  ))}
                </Card>
              </View>
            );
          })
        )}
      </Screen>

      <Link href="/add-item" asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add an item"
          style={{
            position: 'absolute', right: 20, bottom: 20, width: 60, height: 60, borderRadius: 30,
            backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center',
            borderWidth: theme.shape.borderWidth >= 2 ? theme.shape.borderWidth : 0, borderColor: c.line,
            shadowColor: theme.shape.hardShadow?.color ?? '#000', shadowOpacity: theme.shape.hardShadow ? 1 : 0.2,
            shadowRadius: theme.shape.hardShadow ? 0 : 10, shadowOffset: { width: theme.shape.hardShadow?.x ?? 0, height: theme.shape.hardShadow?.y ?? 6 },
            elevation: 6,
          }}
        >
          <Icon name="plus" size={26} color={c.onPrimary} strokeWidth={2.6} />
        </Pressable>
      </Link>

      <Sheet visible={!!picked} onClose={() => setPicked(null)} title={picked?.item.name ?? ''}>
        {picked ? (
          <>
            <Txt size={14} color={c.muted}>
              {describeItem(picked)}
              {picked.useBy ? ` · use by ${formatDay(picked.useBy)}` : ''}
              {picked.item.visibility === 'private' ? ' · only you can see this' : ''}
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Txt variant="heavy" size={15}>Add to the shopping list</Txt>
                {picked.item.visibility === 'private' ? <Txt size={12} color={c.muted}>Everyone in the home sees the list.</Txt> : null}
              </View>
              <Toggle label="Add to the shopping list" value={addToList} onChange={setAddToList} />
            </View>
            <Button label="Used it up" busy={busy} onPress={() => finish('used')} />
            <Button
              kind="quiet"
              label="Edit"
              onPress={() => {
                const { id } = picked.item;
                setPicked(null);
                router.push(`/add-item?id=${encodeURIComponent(id)}`);
              }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Button kind="quiet" label="It went in the bin" onPress={() => finish('binned')} />
              <Button kind="danger" label="Delete" onPress={() => finish('delete')} />
            </View>
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
