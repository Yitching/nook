import { useState } from 'react';
import { View } from 'react-native';
import { readRepeat, REPEAT_MAX, sameGap, splitRepeat, type Gap, type RepeatUnit } from '../lib/repeat';
import { useTheme } from '../theme/ThemeProvider';
import { Field, Pill, Txt } from './kit';

/**
 * "How often": the usual choices, plus Custom for any other gap. The value is
 * null for once, and undefined while a custom one isn't valid.
 */
export function RepeatPicker({ presets, units, value, onChange }: {
  presets: { label: string; value: Gap | null }[];
  units: RepeatUnit[];
  value: Gap | null | undefined;
  onChange(value: Gap | null | undefined): void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [custom, setCustom] = useState(() => !presets.some((p) => sameGap(p.value, value)));
  const first: Gap = { n: units[0].size, in: units[0].in };
  const start = splitRepeat(value ?? first, units);
  const [count, setCount] = useState(`${start.count}`);
  const [unit, setUnit] = useState(start.unit);

  const openCustom = () => {
    if (custom) return;
    // Start from whatever was picked.
    const from = splitRepeat(value ?? first, units);
    setCustom(true);
    setCount(`${from.count}`);
    setUnit(from.unit);
    onChange(value ?? first);
  };
  const edit = (nextCount: string, nextUnit: RepeatUnit) => {
    setCount(nextCount);
    setUnit(nextUnit);
    onChange(readRepeat(nextCount, nextUnit));
  };

  return (
    <View style={{ gap: 8 }}>
      <Txt variant="heavy" size={15}>How often</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {presets.map((p) => (
          <Pill
            key={p.label}
            compact
            label={p.label}
            selected={!custom && sameGap(value, p.value)}
            onPress={() => {
              setCustom(false);
              onChange(p.value);
            }}
          />
        ))}
        <Pill compact label="Custom" selected={custom} onPress={openCustom} />
      </View>
      {custom ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Txt variant="bold" size={15}>Every</Txt>
          <Field
            accessibilityLabel={`Number of ${unit.many}`}
            value={count}
            onChangeText={(text) => edit(text, unit)}
            keyboardType="number-pad"
            maxLength={3}
            selectTextOnFocus
            style={{ width: 72, textAlign: 'center' }}
          />
          {[...units].reverse().map((u) => (
            <Pill key={u.many} compact label={count.trim() === '1' ? u.one : u.many} selected={unit.many === u.many} onPress={() => edit(count, u)} />
          ))}
        </View>
      ) : null}
      {custom && value === undefined ? (
        <Txt variant="bold" size={13} color={c.danger}>{`Type a whole number from 1 to ${Math.floor(REPEAT_MAX[unit.in] / unit.size)}.`}</Txt>
      ) : null}
    </View>
  );
}
