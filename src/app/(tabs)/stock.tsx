import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { stockRows, type StockRow } from '../../data/derive';
import { useNook } from '../../data/NookProvider';
import { today } from '../../lib/dates';
import { useTheme } from '../../theme/ThemeProvider';
import { Icon } from '../../ui/art';
import { ItemSheet } from '../../ui/ItemSheet';
import { AddBar, Button, Card, Divider, Field, Message, Pill, Row, Screen, Txt } from '../../ui/kit';
import { useBigText } from '../../ui/useBigText';
import { HomeLine, ItemRow } from '../../ui/parts';

const GROUPS = [
  { key: 'expired', title: 'Expired', tone: 'hot' },
  { key: 'soon', title: 'This week', tone: 'warm' },
  { key: 'later', title: 'Later', tone: 'muted' },
  { key: 'undated', title: 'No date', tone: 'muted' },
] as const;

export default function StockScreen() {
  const { snapshot } = useNook();
  const { big, probe } = useBigText();
  const { theme } = useTheme();
  const c = theme.colors;
  const [location, setLocation] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<StockRow | null>(null);

  const rows = useMemo(() => (snapshot ? stockRows(snapshot, today()) : []), [snapshot]);
  if (!snapshot) return null;

  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => (!location || r.item.locationId === location) && (!q || r.item.name.toLowerCase().includes(q)));
  const place = snapshot.locations.find((l) => l.id === location);

  return (
    <View style={{ flex: 1 }}>
      <Screen padBottom={32}>
        <View style={{ gap: 2 }}>
          <Txt variant="head" size={32} accessibilityRole="header">Stock</Txt>
          <HomeLine detail={`${rows.length} ${rows.length === 1 ? 'item' : 'items'}`} />
        </View>

        <Field value={query} onChangeText={setQuery} placeholder="Search milk, sunscreen, rice…" label={undefined} accessibilityLabel="Search stock" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 6 }}>
          <Pill label="All" selected={location === null} onPress={() => setLocation(null)} />
          {snapshot.locations.map((l) => (
            <Pill key={l.id} label={l.name} selected={location === l.id} onPress={() => setLocation(l.id)} />
          ))}
        </ScrollView>

        {probe}
        {big ? <Button label={place ? `Add to ${place.name}` : 'Add an item'} onPress={() => router.push(place ? `/add-item?place=${encodeURIComponent(place.id)}` : '/add-item')} /> : null}
        {shown.length === 0 ? (
          <Message
            title={rows.length === 0 ? 'Nothing tracked yet' : q ? `No “${query.trim()}”${place ? ` in ${place.name}` : ''}` : `Nothing in the ${place?.name.toLowerCase()}`}
            body={rows.length === 0 ? 'Add the things in your fridge, freezer, pantry and bathroom, and nook will remind you before they go off.' : q ? 'Check the spelling, or look in All.' : `Add what you keep there.`}
          />
        ) : (
          GROUPS.map((g) => {
            const list = shown.filter((r) => r.bucket === g.key);
            if (list.length === 0) return null;
            const color = theme.shape.borderWidth >= 2 || theme.dark ? c.ink : g.tone === 'hot' ? c.hotInk : g.tone === 'warm' ? c.warmInk : c.muted;
            return (
              <View key={g.key} style={{ gap: 8 }}>
                <Txt variant="head" size={18} color={color} accessibilityRole="header" aria-level={2}>{g.title}</Txt>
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
        {q ? null : (
          <Card>
            <Pressable accessibilityRole="link" onPress={() => router.push('/removed')}>
              <Row>
                <View style={{ flex: 1 }}>
                  <Txt variant="heavy" size={15}>Recently removed</Txt>
                  <Txt size={14} color={c.muted}>Put back something that went by mistake</Txt>
                </View>
                <Icon name="chevronRight" size={18} color={c.muted} />
              </Row>
            </Pressable>
          </Card>
        )}
      </Screen>

      {big ? null : <AddBar label={place ? `Add to ${place.name}` : 'Add an item'} onPress={() => router.push(place ? `/add-item?place=${encodeURIComponent(place.id)}` : '/add-item')} />}
      <ItemSheet row={picked} onClose={() => setPicked(null)} />
    </View>
  );
}
