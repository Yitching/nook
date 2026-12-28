import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { Txt } from './kit';

/** One line of help that stays away on this device once it's dismissed. */
export function Hint({ id, text }: { id: string; text: string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [shown, setShown] = useState(false);
  const key = `nook.hint.${id}`;
  useEffect(() => {
    AsyncStorage.getItem(key).then((seen) => setShown(!seen), () => {});
  }, [key]);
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
