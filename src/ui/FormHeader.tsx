import { Pressable, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Txt } from './kit';

/** The top of a full-screen page: a round close or back button and a centred title. */
export function FormHeader({ title, onClose, back = false }: { title: string; onClose(): void; back?: boolean }) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={back ? 'Back' : 'Close'}
        onPress={onClose}
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: Math.max(theme.shape.borderWidth, 1), borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name={back ? 'chevronLeft' : 'close'} size={18} strokeWidth={2.4} />
      </Pressable>
      <Txt variant="head" size={24} accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{title}</Txt>
      <View style={{ width: 44 }} />
    </View>
  );
}
