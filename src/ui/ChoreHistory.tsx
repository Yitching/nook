import { useState } from 'react';
import { View } from 'react-native';
import { choreTitle, personWho } from '../data/derive';
import type { HomeSnapshot } from '../data/types';
import { formatShortDay, today } from '../lib/dates';
import { useTheme } from '../theme/ThemeProvider';
import { Card, Divider, Row, SectionTitle, TextAction, Txt } from './kit';

const FEW = 5;
const MORE = 20;

/** Who really did each chore, newest first. Today's are already ticked in the list above. */
export function ChoreHistory({ snapshot, me }: { snapshot: HomeSnapshot; me: string }) {
  const c = useTheme().theme.colors;
  const [count, setCount] = useState(FEW);
  const on = today();
  const done = snapshot.completions.filter((d) => d.completedOn < on).sort((a, b) => b.completedOn.localeCompare(a.completedOn));
  if (!done.length) return null;
  const all = count >= done.length;
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle right={done.length > FEW ? <TextAction label={all ? 'Show less' : 'Show more'} name={all ? 'Show fewer done chores' : 'Show more done chores'} onPress={() => setCount(all ? FEW : count + MORE)} /> : undefined}>Done lately</SectionTitle>
      <Card>
        {done.slice(0, count).map((d, i) => (
          <View key={d.id}>
            {i > 0 ? <Divider /> : null}
            <Row>
              <View style={{ flex: 1 }}>
                <Txt variant="heavy" size={15}>{choreTitle(snapshot, d.choreId)}</Txt>
                <Txt size={13} color={c.muted}>{`Done by ${personWho(snapshot, me, d.userId)}`}</Txt>
              </View>
              <Txt variant="bold" size={13} color={c.muted}>{formatShortDay(d.completedOn)}</Txt>
            </Row>
          </View>
        ))}
      </Card>
    </View>
  );
}
