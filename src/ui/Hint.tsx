import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { Txt } from './kit';

/** One line of help that stays away on this device once it's dismissed. `after` is a tip to be done with first. */
export function Hint({ id, text, after }: { id: string; text: string; after?: string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [shown, setShown] = useState(false);
  const key = `nook.hint.${id}`;
  useEffect(() => {
    Promise.all([AsyncStorage.getItem(key), after ? AsyncStorage.getItem(`nook.hint.${after}`) : '1']).then(([seen, ready]) => setShown(!seen && !!ready), () => {});
  }, [key, after]);
  if (!shown) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 14, borderRadius: 14, backgroundColor: c.soft }}>
      <Txt variant="bold" size={14} style={{ flex: 1, paddingVertical: 8 }}>{text}</Txt>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Got it, hide this tip"
        onPress={() => {
          setShown(false);
          AsyncStorage.setItem(key, '1').catch(() => {});
        }}
        style={{ minHeight: 44, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }}
      >
        <Txt variant="heavy" size={14} style={{ textDecorationLine: 'underline' }}>Got it</Txt>
      </Pressable>
    </View>
  );
}
