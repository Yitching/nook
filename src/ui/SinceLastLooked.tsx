import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { personWho } from '../data/derive';
import { useNook } from '../data/NookProvider';
import type { HomeSnapshot } from '../data/types';
import { formatShortDay, toDateOnly, today } from '../lib/dates';
import { latest, newsLine, newsSince, newsSummary } from '../lib/news';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Button, Card, Divider, Row, Txt } from './kit';
import { Sheet } from './Sheet';

const MOST = 30;
const upper = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

/** On Today: one line about what the others did, until you've read it or put it away. */
export function SinceLastLooked() {
  const { snapshot, me, activeHome } = useNook();
  if (!snapshot || !me || !activeHome || snapshot.members.length < 2) return null;
  return <Line key={`${me}.${activeHome.id}`} snapshot={snapshot} me={me} home={activeHome.id} />;
}

function Line({ snapshot, me, home }: { snapshot: HomeSnapshot; me: string; home: string }) {
  const { backend } = useNook();
  const c = useTheme().theme.colors;
  const key = `nook.looked.${me}.${home}`;
  const [since, setSince] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const looked = (at: number) => {
    setSince(at);
    AsyncStorage.setItem(key, String(at)).catch(() => {});
  };
  useEffect(() => {
    let here = true;
    AsyncStorage.getItem(key).then((saved) => {
      if (!here) return;
      if (saved) setSince(Number(saved));
      // The first time on this phone, nothing is news yet. The demo has some to show.
      else if (backend.mode === 'demo') setSince(1);
      else looked(latest(snapshot, Date.now()) || 1);
    }, () => {});
    return () => { here = false; };
    // Only when it opens: what's here then is where the news starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const news = useMemo(() => (since ? newsSince(snapshot, me, since) : []), [snapshot, me, since]);
  if (!news.length) return null;

  const name = (id: string) => upper(personWho(snapshot, me, id));
  const summary = newsSummary(news, name);
  const read = () => {
    setOpen(false);
    looked(Math.max(since ?? 0, latest(snapshot, Date.now())));
  };
  const when = (at: number) => {
    const d = new Date(at);
    const day = toDateOnly(d);
    return day === today() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : formatShortDay(day);
  };
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Since you last looked: ${summary} See them all`} onPress={() => setOpen(true)} style={{ flex: 1 }}>
          <Row style={{ paddingRight: 4 }}>
            <View style={{ flex: 1 }}>
              <Txt variant="heavy" size={13} color={c.muted}>Since you last looked</Txt>
              <Txt variant="bold" size={15} numberOfLines={3}>{summary}</Txt>
            </View>
          </Row>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Hide what’s new" onPress={read} style={{ width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={18} color={c.muted} />
        </Pressable>
      </View>
      <Sheet visible={open} onClose={read} title="Since you last looked">
        <Card>
          {news.slice(0, MOST).map((n, i) => (
            <View key={n.key}>
              {i > 0 ? <Divider /> : null}
              <Row>
                <View style={{ flex: 1 }}>
                  <Txt variant="heavy" size={15}>{`${name(n.by)} ${newsLine(n)}`}</Txt>
                  <Txt size={13} color={c.muted}>{[n.detail, when(n.at)].filter(Boolean).join(' · ')}</Txt>
                </View>
              </Row>
            </View>
          ))}
        </Card>
        {news.length > MOST ? <Txt size={13} color={c.muted}>{`And ${news.length - MOST} more before that.`}</Txt> : null}
        <Button label="Done" onPress={read} />
      </Sheet>
    </Card>
  );
}
