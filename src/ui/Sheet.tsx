import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { Txt } from './kit';
import { useBackCloses } from './sheetHistory';

/** A bottom sheet over a dimmed backdrop. Tapping the backdrop closes it. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose(): void; title: string; children: ReactNode }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const c = theme.colors;
  useBackCloses(visible, onClose);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,18,30,0.5)' }} />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: c.bg,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderTopWidth: Math.max(theme.shape.borderWidth, 1),
            borderColor: c.line,
            width: '100%',
            maxHeight: '92%',
            maxWidth: 560,
            alignSelf: 'center',
          }}
        >
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 20) + 10, gap: 14 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.muted, opacity: 0.4 }} />
          <Txt variant="head" size={24} accessibilityRole="header">{title}</Txt>
          {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
