import { View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { Mascot } from '../../ui/art';
import { Card, Screen, Txt } from '../../ui/kit';

export default function ListsScreen() {
  const { theme, fun } = useTheme();
  return (
    <Screen>
      <Txt variant="head" size={32} accessibilityRole="header">Lists</Txt>
      <Card innerStyle={{ padding: 20, gap: 10, alignItems: 'center' }}>
        {fun ? <Mascot size={72} /> : null}
        <Txt variant="head" size={20} style={{ textAlign: 'center' }}>Shared shopping lists are coming next</Txt>
        <View style={{ maxWidth: 320 }}>
          <Txt size={14} color={theme.colors.muted} style={{ textAlign: 'center' }}>
            Soon, anything you use up or bin can go straight onto your home’s list.
          </Txt>
        </View>
      </Card>
    </Screen>
  );
}
