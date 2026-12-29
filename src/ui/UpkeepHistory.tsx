import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { Upkeep } from '../data/types';
import { formatDay } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { useTheme } from '../theme/ThemeProvider';
import { Card, Divider, Row, SectionTitle, TextAction, Txt } from './kit';

const FEW = 3;

/** Every time a job was done: when, who, what it cost and any note. */
export function UpkeepHistory({ upkeep: u, onEdit }: { upkeep: Upkeep; onEdit(recordId: string): void }) {
  const { snapshot, me } = useNook();
  const c = useTheme().theme.colors;
  const [all, setAll] = useState(false);
  if (u.history.length === 0) return null;
  const total = u.history.reduce((sum, r) => sum + (r.costCents ?? 0), 0);
  const name = (id: string) => (id === me ? 'You' : snapshot?.members.find((m) => m.userId === id)?.displayName ?? 'Someone who’s left');

  return (
    <View style={{ gap: 6 }}>
      <SectionTitle right={u.history.length > FEW ? <TextAction label={all ? 'Show less' : `Show all ${u.history.length}`} onPress={() => setAll(!all)} /> : undefined}>History</SectionTitle>
      {total > 0 ? <Txt size={13} color={c.muted}>{`${formatMoney(total)} spent so far`}</Txt> : null}
      <Card>
        {(all ? u.history : u.history.slice(0, FEW)).map((r, i) => {
          const about = [r.by ? name(r.by) : null, r.note].filter(Boolean).join(' · ');
          return (
            <View key={r.id}>
              {i > 0 ? <Divider /> : null}
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${[formatDay(r.doneOn), about, r.costCents ? formatMoney(r.costCents) : ''].filter(Boolean).join(', ')}`} onPress={() => onEdit(r.id)}>
                <Row>
                  <View style={{ flex: 1, minHeight: 28, justifyContent: 'center' }}>
                    <Txt variant="heavy" size={15}>{formatDay(r.doneOn)}</Txt>
                    {about ? <Txt size={13} color={c.muted}>{about}</Txt> : null}
                  </View>
                  {r.costCents ? <Txt variant="heavy" size={15}>{formatMoney(r.costCents)}</Txt> : null}
                  <Txt variant="heavy" size={14} color={c.link}>Edit</Txt>
                </Row>
              </Pressable>
            </View>
          );
        })}
      </Card>
    </View>
  );
}
