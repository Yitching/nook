import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { TodayChore } from '../data/derive';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Chip, Row, Txt } from './kit';

export function ChoreLine({ row, who, onToggle }: { row: TodayChore; who: string; onToggle(): Promise<void> }) {
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const [busy, setBusy] = useState(false);
  const locked = row.done && !row.myCompletionId;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: row.done, disabled: locked || busy }}
      accessibilityLabel={`${row.chore.title}, ${who}${fun ? `, ${row.chore.points} points` : ''}`}
      disabled={locked || busy}
      onPress={async () => {
        setBusy(true);
        try {
          await onToggle();
        } finally {
          setBusy(false);
        }
      }}
    >
      <Row>
        <View
          style={{
            width: 28, height: 28, borderRadius: 9, borderWidth: 2, borderColor: c.primary,
            backgroundColor: row.done ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center',
            opacity: busy ? 0.5 : 1,
          }}
        >
          {row.done ? <Icon name="check" size={16} color={c.onPrimary} strokeWidth={3.2} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="heavy" size={15} color={row.done ? c.muted : c.ink} style={row.done ? { textDecorationLine: 'line-through' } : null}>
            {row.chore.title}
          </Txt>
          <Txt size={12} color={c.muted}>{who}</Txt>
        </View>
        {fun ? <Chip label={`+${row.chore.points}`} tone="ok" /> : null}
      </Row>
    </Pressable>
  );
}
