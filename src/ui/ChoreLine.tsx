import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { TodayChore } from '../data/derive';
import { useTheme } from '../theme/ThemeProvider';
import { Icon, type ICONS } from './art';
import { Row, Txt } from './kit';
import { PointsBadge } from './Points';

type Open = { label: string; icon: keyof typeof ICONS; onPress(): void };

/** A chore due today. The box ticks it off; the rest of the row does whatever `open` says. */
export function ChoreLine({ row, who, onToggle, open }: { row: TodayChore; who: string; onToggle(): Promise<void>; open: Open }) {
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const [busy, setBusy] = useState(false);
  const locked = row.done && !row.myCompletionId;
  return (
    <Row>
      <Pressable
        accessibilityRole="checkbox"
        aria-checked={row.done}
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
        style={{ minHeight: 48, minWidth: 56, marginVertical: -4, marginLeft: -14, marginRight: -12, paddingLeft: 14, justifyContent: 'center' }}
      >
        <View
          style={{
            width: 30, height: 30, borderRadius: 9, borderWidth: 2, borderColor: c.primary,
            backgroundColor: row.done ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center',
            opacity: busy ? 0.5 : 1,
          }}
        >
          {row.done ? <Icon name="check" size={16} color={c.onPrimary} strokeWidth={3.2} /> : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open.label}
        onPress={open.onPress}
        style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}
      >
        <View style={{ flex: 1 }}>
          <Txt variant="heavy" size={15} color={row.done ? c.muted : c.ink} style={row.done ? { textDecorationLine: 'line-through' } : null}>
            {row.chore.title}
          </Txt>
          <Txt size={13} color={c.muted}>{who}</Txt>
        </View>
        {fun ? <PointsBadge points={row.chore.points} /> : null}
        {open.icon === 'pencil' ? <Txt variant="heavy" size={14} color={c.link}>Edit</Txt> : <Icon name={open.icon} size={18} color={c.muted} />}
      </Pressable>
    </Row>
  );
}
