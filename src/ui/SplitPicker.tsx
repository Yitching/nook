import { View } from 'react-native';
import { personWho } from '../data/derive';
import { useNook } from '../data/NookProvider';
import { formatMoney } from '../lib/money';
import { cleanSplit, shares } from '../lib/split';
import { useTheme } from '../theme/ThemeProvider';
import { Pill, Txt } from './kit';

/** Whose cost something is, in equal shares, and what that comes to. */
export function SplitPicker({ value, onChange, amountCents, paidBy }: { value: string[]; onChange(people: string[]): void; amountCents: number | null; paidBy: string | null }) {
  const { snapshot, me } = useNook();
  const c = useTheme().theme.colors;
  if (!snapshot) return null;
  const split = paidBy ? cleanSplit(value, paidBy) : null;
  const each = split && amountCents ? [...new Set(shares(amountCents, split).values())].sort((a, b) => b - a) : [];
  const only = split?.length === 1 ? personWho(snapshot, me, split[0]) : null;
  const says = !split
    ? 'Not split. Nobody owes anything for it.'
    : only
      ? `${only === 'you' ? 'You owe' : `${only} owes`} all of it.`
      : `Split ${split.length} ways${each.length ? `, ${each.map(formatMoney).join(' or ')} each` : ''}.`;
  return (
    <View style={{ gap: 8 }}>
      <Txt variant="heavy" size={15}>Split between</Txt>
      <View role="group" accessibilityLabel="Split between" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {snapshot.members.map((m) => {
          const on = value.includes(m.userId);
          return <Pill key={m.userId} compact label={m.userId === me ? 'You' : m.displayName} name={`Split with ${m.userId === me ? 'you' : m.displayName}`} selected={on} onPress={() => onChange(on ? value.filter((v) => v !== m.userId) : [...value, m.userId])} />;
        })}
      </View>
      <Txt size={13} color={c.muted} accessibilityLiveRegion="polite">{says}</Txt>
    </View>
  );
}
