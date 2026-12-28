import { View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { Pill, Txt } from './kit';

/** Picks someone in the home, or "Anyone" when that's allowed. */
export function PersonPicker({ label, value, onChange, anyone = false }: { label: string; value: string | null; onChange(id: string | null): void; anyone?: boolean }) {
  const { snapshot, me } = useNook();
  return (
    <View style={{ gap: 8 }}>
      <Txt variant="heavy" size={14}>{label}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {anyone ? <Pill compact label="Anyone" selected={value === null} onPress={() => onChange(null)} /> : null}
        {snapshot?.members.map((m) => (
          <Pill key={m.userId} compact label={m.userId === me ? 'You' : m.displayName} selected={value === m.userId} onPress={() => onChange(m.userId)} />
        ))}
      </View>
    </View>
  );
}
