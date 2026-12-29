import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { Txt } from './kit';

/**
 * Whether there's little room for words: a narrow screen, a zoomed page, or
 * the phone's text, or nook's own, made larger. Browsers don't report text size, so `probe`
 * (put it anywhere on the page) measures a word instead.
 */
export function useBigText() {
  const { width } = useWindowDimensions();
  const { scale } = useTheme();
  const [wide, setWide] = useState(false);
  const probe = (
    <View aria-hidden style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', alignSelf: 'flex-start' }}>
      <Txt variant="heavy" size={13} numberOfLines={1} onLayout={(e) => setWide(e.nativeEvent.layout.width > 76)}>Shopping</Txt>
    </View>
  );
  return { big: wide || width < 340 * scale, probe };
}
