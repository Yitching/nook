import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dueSummary, homeDue } from '../data/derive';
import { useNook } from '../data/NookProvider';
import { HomeForms } from '../screens/HomeSetup';
import { useTheme } from '../theme/ThemeProvider';
import { Icon, Mascot } from '../ui/art';
import { Button, cardStyle, Txt } from '../ui/kit';
import { useToast } from '../ui/Toast';

export default function HomesSheet() {
  const { homes, activeHome, setActiveHome, snapshot, otherHomes, refreshOthers, me } = useNook();
  const { theme, fun } = useTheme();
  const insets = useSafeAreaInsets();
  const c = theme.colors;
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  useEffect(() => { void refreshOthers(); }, [refreshOthers]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,18,30,0.5)' }} />
      <View
        accessibilityViewIsModal
        style={{
          maxHeight: '88%', backgroundColor: c.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30,
          borderTopWidth: Math.max(theme.shape.borderWidth, 1), borderColor: c.line, width: '100%', maxWidth: 560, alignSelf: 'center',
        }}
      >
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 20) + 10, gap: 16 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.muted, opacity: 0.4 }} />
          <Txt variant="head" size={26} accessibilityRole="header">Your homes</Txt>

          <View style={{ gap: 12 }}>
            {homes.map((h, i) => {
              const current = h.id === activeHome?.id;
              const s = current ? snapshot : otherHomes[h.id];
              const due = homes.length > 1 && s && me ? dueSummary(homeDue(s, me)) ?? 'Nothing waiting for you' : null;
              return (
                <Pressable
                  key={h.id}
                  accessibilityRole="button"
                  aria-current={current ? 'true' : undefined}
                  accessibilityLabel={`${h.name}, ${h.memberNames.join(', ')}${due ? `. ${due}` : ''}${current ? ', current home' : ''}`}
                  onPress={async () => {
                    if (!current) {
                      await setActiveHome(h.id);
                      toast({ text: `You’re now in ${h.name}.` });
                    }
                    close();
                  }}
                  style={[cardStyle(theme), { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, padding: 12, borderWidth: current ? 2.5 : theme.shape.borderWidth, borderColor: current ? c.primary : c.line }]}
                >
                  <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: i % 2 ? c.warmBg : c.soft, alignItems: 'center', justifyContent: 'center' }}>
                    {fun ? <Mascot size={48} body={i % 2 ? '#FFFFFF' : undefined} roof={i % 2 ? c.primary : undefined} /> : <Icon name="home" size={24} color={i % 2 ? c.warmInk : c.link} />}
                  </View>
                  <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 110, gap: 2 }}>
                    <Txt variant="head" size={18}>{h.name}</Txt>
                    <Txt variant="bold" size={13} color={c.muted}>{h.memberNames.join(', ')}</Txt>
                    {due ? <Txt variant="bold" size={13} color={c.link}>{due}</Txt> : null}
                  </View>
                  {current ? (
                    <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="check" size={16} color={c.onPrimary} strokeWidth={2.8} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {homes.length > 1 && !adding ? <Button kind="soft" label="See what’s due in all of them" onPress={() => router.replace('/all-homes')} /> : null}
          {adding ? (
            <HomeForms onDone={close} />
          ) : (
            <Button label="Create or join a home" onPress={() => setAdding(true)} />
          )}

          <Txt size={13} color={c.muted}>
            {fun
              ? "Nooky keeps an eye on every home you're in. Reminders are labelled by home, and you can mute one in its settings."
              : "You get reminders from every home you're in, labelled by home. To mute one, open its settings."}
          </Txt>
        </ScrollView>
      </View>
    </View>
  );
}
