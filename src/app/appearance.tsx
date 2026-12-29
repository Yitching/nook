import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { FONT_KEYS, FONTS } from '../theme/fonts';
import { useLettering, useTheme } from '../theme/ThemeProvider';
import { scaled, TEXT_SIZES, textScale } from '../theme/textSize';
import { THEMES, type Theme, type ThemeKey } from '../theme/tokens';
import { DoorwayMark, FoodFace, Icon, Mascot } from '../ui/art';
import { Button, Card, Chip, Divider, Row, Screen, SectionTitle, Toggle, Txt } from '../ui/kit';

const FAVOURITES: ThemeKey[] = ['minimal', 'sunny', 'soda'];
const MORE: ThemeKey[] = ['bubblegum', 'matcha', 'midnight'];

export default function AppearanceScreen() {
  const { profile, updateProfile } = useNook();
  const { theme, fun, scale } = useTheme();
  // So each choice below is shown in its own lettering.
  useLettering(...FONT_KEYS);
  const c = theme.colors;
  if (!profile) return null;

  const pick = (key: ThemeKey) => updateProfile({ theme: key });

  return (
    <Screen padBottom={48}>
      <View style={{ gap: 4 }}>
        <Pressable
          accessibilityRole="link"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, alignSelf: 'flex-start' }}
        >
          <Icon name="chevronLeft" size={18} color={c.link} strokeWidth={2.4} />
          <Txt variant="heavy" size={15} color={c.link}>Home settings</Txt>
        </Pressable>
        <Txt variant="head" size={32} accessibilityRole="header">{'Look & feel'}</Txt>
      </View>

      <View style={{ gap: 8 }}>
        <Txt variant="heavy" size={13} color={c.muted} style={{ letterSpacing: 1, textTransform: 'uppercase' }}>Preview</Txt>
        <Card innerStyle={{ padding: 14, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {fun ? <Mascot size={54} /> : null}
            <View style={{ flex: 1 }}>
              <Txt variant="head" size={20}>{fun ? '3 snacks need rescuing!' : 'Good evening'}</Txt>
              <Txt size={13} color={c.muted}>{fun ? 'Keep your 5-day streak going' : '3 things to use up this week'}</Txt>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: c.bg }}>
            {fun ? <FoodFace urgency="warm" color="#EEF3FA" size={30} /> : null}
            <Txt variant="heavy" size={15} style={{ flex: 1 }}>Fresh milk</Txt>
            <Chip label="Tomorrow" tone="warm" />
          </View>
          {fun ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="5-day streak" tone="warm" />
              <Chip label="You · 95 pts" tone="ok" />
              <Chip label="88% saved" tone="soft" />
            </View>
          ) : null}
        </Card>
      </View>

      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Text size">
        <SectionTitle>Text size</SectionTitle>
        <Card>
          {[null, ...TEXT_SIZES].map((k, i) => {
            const on = (profile.textSize ?? null) === k;
            const name = k === null ? 'Normal' : k === 'large' ? 'Large' : 'Extra large';
            return (
              <View key={k ?? 'normal'}>
                {i > 0 ? <Divider /> : null}
                <Pressable accessibilityRole="radio" aria-checked={on} accessibilityLabel={name} onPress={() => updateProfile({ textSize: k })}>
                  <Row style={{ minHeight: 50 }}>
                    {/* Each one is shown at its own size. */}
                    <Txt fixed variant="heavy" size={scaled(16, textScale(k))} style={{ flex: 1 }}>{name}</Txt>
                    <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2.5, borderColor: on ? c.primary : c.control, alignItems: 'center', justifyContent: 'center' }}>
                      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary }} /> : null}
                    </View>
                  </Row>
                </Pressable>
              </View>
            );
          })}
        </Card>
      </View>

      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Theme">
        <SectionTitle>Theme</SectionTitle>
        {FAVOURITES.map((k) => (
          <ThemeOption key={k} option={profile.font ? { ...THEMES[k], fonts: theme.fonts } : THEMES[k]} selected={profile.theme === k} accent={c.primary} onPress={() => pick(k)} />
        ))}
        <Txt variant="heavy" size={14} color={c.muted} style={{ marginTop: 6 }}>More themes</Txt>
        {MORE.map((k) => (
          <ThemeOption key={k} option={profile.font ? { ...THEMES[k], fonts: theme.fonts } : THEMES[k]} selected={profile.theme === k} accent={c.primary} onPress={() => pick(k)} />
        ))}
      </View>

      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Font">
        <SectionTitle>Font</SectionTitle>
        <Card>
          {[null, ...FONT_KEYS].map((k, i) => {
            const on = (profile.font ?? null) === k;
            const { name, about, fonts } = k ? FONTS[k] : { name: 'Theme’s own', about: `The one made for ${theme.name}.`, fonts: THEMES[profile.theme].fonts };
            return (
              <View key={k ?? 'theme'}>
                {i > 0 ? <Divider /> : null}
                <Pressable accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${name}. ${about}`} onPress={() => updateProfile({ font: k })}>
                  <Row>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.head, fontSize: scaled(18, scale), lineHeight: scaled(24, scale), color: c.ink }}>{name}</Text>
                      <Text style={{ fontFamily: fonts.body, fontSize: scaled(14, scale), lineHeight: scaled(19, scale), color: c.muted }}>{about}</Text>
                    </View>
                    <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2.5, borderColor: on ? c.primary : c.control, alignItems: 'center', justifyContent: 'center' }}>
                      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary }} /> : null}
                    </View>
                  </Row>
                </Pressable>
              </View>
            );
          })}
        </Card>
      </View>

      <Card innerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <View style={{ flex: 1 }}>
          <Txt variant="heavy" size={15}>Fun extras</Txt>
          <Txt size={13} color={c.muted}>Nooky, food faces, streaks and chore points</Txt>
        </View>
        <Toggle label="Fun extras" value={fun} onChange={(v) => updateProfile({ funExtras: v })} />
      </Card>
      {profile.funExtras !== null ? (
        <Button
          kind="quiet"
          label={`Use ${theme.name}'s default (${theme.funByDefault ? 'on' : 'off'})`}
          onPress={() => updateProfile({ funExtras: null })}
        />
      ) : null}

      <Txt size={13} color={c.muted}>
        This only changes nook on your phone. Everyone you live with keeps their own look, and chore points count either way.
      </Txt>
    </Screen>
  );
}

/** Each option is drawn in its own theme, so you can see it before picking it. */
function ThemeOption({ option, selected, accent, onPress }: { option: Theme; selected: boolean; accent: string; onPress(): void }) {
  const { scale } = useTheme();
  const o = option.colors;
  const sticker = option.shape.borderWidth >= 2;
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={selected}
      accessibilityLabel={`${option.name}. ${option.tagline}`}
      onPress={onPress}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 14, borderRadius: 18,
        backgroundColor: o.bg, borderWidth: selected ? 3 : 1.5, borderColor: selected ? accent : sticker ? o.line : o.line,
      }}
    >
      <View style={{ width: 48, height: 48, borderRadius: 13, backgroundColor: o.iconTile, alignItems: 'center', justifyContent: 'center', borderWidth: sticker ? 2 : 0, borderColor: o.line }}>
        {option.key === 'minimal' ? (
          <DoorwayMark size={40} />
        ) : (
          <Mascot
            size={42}
            body={option.key === 'soda' ? '#E8F6FF' : option.mascot.body}
            roof={option.key === 'sunny' ? '#1E1A16' : option.mascot.roof}
            cheek={option.mascot.cheek}
          />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: option.fonts.head, fontSize: scaled(17, scale), color: o.ink }}>{option.name}</Text>
        <Text style={{ fontFamily: option.fonts.body, fontSize: scaled(13, scale), color: o.muted }}>{option.tagline}</Text>
      </View>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2.5, borderColor: selected ? accent : o.muted, alignItems: 'center', justifyContent: 'center' }}>
        {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: accent }} /> : null}
      </View>
    </Pressable>
  );
}
