import { router } from 'expo-router';
import { View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { Item } from '../data/types';
import { addDays, daysBetween, formatShortDay, today } from '../lib/dates';
import { useTheme } from '../theme/ThemeProvider';
import { FormHeader } from '../ui/FormHeader';
import { Button, Card, Divider, Message, Row, Screen, Txt } from '../ui/kit';
import { useDo } from '../ui/Toast';

const HOW = { used: 'Used up', binned: 'Binned', deleted: 'Deleted', active: '' } as const;

/** What left Stock in the last 30 days, with a way to put it back. */
export default function RemovedScreen() {
  const { snapshot, me } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const change = useDo();
  if (!snapshot) return null;

  const on = today();
  const gone = snapshot.items
    .filter((i) => i.status !== 'active' && i.finishedOn && i.finishedOn >= addDays(on, -30))
    .sort((a, b) => (a.finishedOn! < b.finishedOn! ? 1 : a.finishedOn! > b.finishedOn! ? -1 : a.name.localeCompare(b.name)));
  const when = (i: Item) => {
    const days = daysBetween(i.finishedOn!, on);
    return days === 0 ? 'today' : days === 1 ? 'yesterday' : formatShortDay(i.finishedOn!);
  };
  const who = (id: string | null) => (id === me ? 'you' : snapshot.members.find((m) => m.userId === id)?.displayName ?? 'someone');

  return (
    <Screen>
      <FormHeader back title="Recently removed" onClose={() => (router.canGoBack() ? router.back() : router.replace('/stock'))} />
      <Txt size={15} color={c.muted}>What left Stock in the last 30 days. Put back anything that went by mistake.</Txt>
      {gone.length === 0 ? (
        <Message title="Nothing removed lately" body="Things you use up, bin or delete show here for 30 days." />
      ) : (
        <Card>
          {gone.map((i, n) => (
            <View key={i.id}>
              {n > 0 ? <Divider /> : null}
              <Row>
                <View style={{ flex: 1 }}>
                  <Txt variant="heavy" size={16}>{i.name}</Txt>
                  <Txt size={14} color={c.muted}>{`${HOW[i.status]} ${when(i)} by ${who(i.finishedBy)}`}</Txt>
                </View>
                <Button
                  kind="quiet"
                  label="Put back"
                  name={`Put ${i.name} back in Stock`}
                  onPress={() => change((b) => b.restoreItem(i.homeId, i), `${i.name} is back in Stock.`, (b) => b.finishItem(i.homeId, i.id, i.status === 'active' ? 'used' : i.status))}
                />
              </Row>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
