import { View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { Toggle, Txt } from './kit';

/** Whether "Milk 2" becomes two milks, each with its own dates. */
export function SeparateRow({ name, count, value, onChange }: { name: string; count: number; value: boolean; onChange(v: boolean): void }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Txt variant="heavy" size={15}>{`Track all ${count} separately`}</Txt>
        <Txt size={13} color={theme.colors.muted}>{value ? 'Each has its own opened and use-by date.' : 'They stay together, with the same dates.'}</Txt>
      </View>
      <Toggle label={`Track all ${count} ${name} separately`} value={value} onChange={onChange} />
    </View>
  );
}
