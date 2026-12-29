import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, View } from 'react-native';
import { dueSummary, homeDue } from '../data/derive';
import { useNook } from '../data/NookProvider';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Card, Row, Txt } from './kit';

/** On Today: one line when something is waiting for you in another home. */
export function Elsewhere() {
  const { homes, activeHome, otherHomes, refreshOthers, me } = useNook();
  const c = useTheme().theme.colors;
  useFocusEffect(useCallback(() => { void refreshOthers(); }, [refreshOthers]));
  if (homes.length < 2 || !me) return null;
  const waiting = homes.flatMap((h) => {
    const s = h.id !== activeHome?.id && otherHomes[h.id];
    const due = s && dueSummary(homeDue(s, me));
    return due ? [{ name: h.name, due }] : [];
  });
  if (!waiting.length) return null;
  const one = waiting.length === 1 ? waiting[0] : null;
  const title = one ? one.name : `${waiting.length} other homes`;
  const about = one ? one.due : waiting.map((w) => w.name).join(', ');
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityLabel={`Also waiting: ${title}, ${about}. See all your homes`} onPress={() => router.push('/all-homes')}>
        <Row>
          <Icon name="home" size={18} color={c.link} />
          <View style={{ flex: 1 }}>
            <Txt variant="heavy" size={15} numberOfLines={2}>{title}</Txt>
            <Txt size={13} color={c.muted} numberOfLines={2}>{about}</Txt>
          </View>
          <Icon name="chevronRight" size={18} color={c.muted} />
        </Row>
      </Pressable>
    </Card>
  );
}
