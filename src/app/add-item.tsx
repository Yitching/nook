import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { formatDay, parseUserDate, today } from '../lib/dates';
import { SHELF_LIFE_CHOICES, useBySentence as sentenceForUseBy } from '../lib/expiry';
import { useTheme } from '../theme/ThemeProvider';
import { Icon, Mascot } from '../ui/art';
import { Button, Card, Field, Message, Pill, Screen, Toggle, Txt } from '../ui/kit';

/** Adds an item, or edits one when opened with ?id=. */
export default function AddItemScreen() {
  const { snapshot, activeHome, act } = useNook();
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [editing] = useState(() => snapshot?.items.find((i) => i.id === id && i.status === 'active') ?? null);
  const [name, setName] = useState(editing?.name ?? '');
  const [locationId, setLocationId] = useState<string | null>(editing ? editing.locationId : snapshot?.locations[0]?.id ?? null);
  const [expiryText, setExpiryText] = useState(editing?.expiryDate ? formatDay(editing.expiryDate) : '');
  const [opened, setOpened] = useState(!!editing?.openedOn);
  const [openedText, setOpenedText] = useState(formatDay(editing?.openedOn ?? today()));
  const [shelfLife, setShelfLife] = useState<number>(editing?.daysGoodAfterOpening ?? 7);
  const [isPrivate, setPrivate] = useState(editing?.visibility === 'private');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const expiryDate = parseUserDate(expiryText);
  const openedOn = opened ? parseUserDate(openedText) : null;
  const expiryBad = expiryText.trim() !== '' && !expiryDate;
  const openedBad = opened && !openedOn;
  const others = (snapshot?.members.length ?? 1) - 1;

  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/stock'));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      // An unopened item can already know how long it lasts once open; keep that.
      const daysGoodAfterOpening = opened ? shelfLife : editing && !editing.openedOn ? editing.daysGoodAfterOpening : null;
      const details = { name, locationId, expiryDate, openedOn, daysGoodAfterOpening };
      await act((b) =>
        editing ? b.updateItem(editing.homeId, editing.id, details) : b.addItem(activeHome!.id, { ...details, private: isPrivate }),
      );
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };

  if (id && !editing) {
    return (
      <Screen>
        <Message title="That item is gone" body="Someone may have used it up or deleted it." action={<Button label="Back to Stock" onPress={close} />} />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen padBottom={130}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={close}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: Math.max(theme.shape.borderWidth, 1), borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={18} strokeWidth={2.4} />
          </Pressable>
          <Txt variant="head" size={24} accessibilityRole="header">{editing ? 'Edit item' : 'Add item'}</Txt>
          <View style={{ width: 44 }} />
        </View>

        <Field label="Name" value={name} onChangeText={setName} placeholder="Sunscreen SPF 50" maxLength={80} autoFocus={!editing} />

        <View style={{ gap: 8 }}>
          <Txt variant="heavy" size={14}>Where is it?</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {snapshot?.locations.map((l) => (
              <Pill key={l.id} compact label={l.name} selected={locationId === l.id} onPress={() => setLocationId(l.id)} />
            ))}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Field label="Expiry printed on pack (optional)" value={expiryText} onChangeText={setExpiryText} placeholder="30 Jun 2028" />
          {expiryBad ? <Txt variant="bold" size={13} color={c.danger}>Try a date like 30 Jun 2028.</Txt> : null}
        </View>

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
            <View style={{ flex: 1 }}>
              <Txt variant="heavy" size={15}>Already opened</Txt>
              <Txt size={13} color={c.muted}>Lots of things expire sooner once open</Txt>
            </View>
            <Toggle label="Already opened" value={opened} onChange={setOpened} />
          </View>
          {opened ? (
            <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 10 }}>
              <Field label="Opened on" value={openedText} onChangeText={setOpenedText} />
              {openedBad ? <Txt variant="bold" size={13} color={c.danger}>Try a date like 10 Jun 2026.</Txt> : null}
              <Txt variant="heavy" size={14}>Good for once open</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {SHELF_LIFE_CHOICES.map((s) => (
                  <Pill key={s.days} compact label={s.label} selected={shelfLife === s.days} onPress={() => setShelfLife(s.days)} />
                ))}
              </View>
            </View>
          ) : null}
        </Card>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: c.warmBg }}>
          {fun ? <Mascot size={40} /> : <Icon name="today" size={18} color={c.warmInk} />}
          <Txt variant="bold" size={14} color={c.warmInk} style={{ flex: 1 }}>
            {sentenceForUseBy({ expiryDate, openedOn, daysGoodAfterOpening: opened ? shelfLife : null })}
          </Txt>
        </View>

        <View style={{ gap: 8 }}>
          <Txt variant="heavy" size={14}>Who can see it</Txt>
          {editing ? null : <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: c.track }}>
            {[
              { label: 'Everyone here', value: false },
              { label: 'Only me', value: true },
            ].map((o) => {
              const on = isPrivate === o.value;
              return (
                <Pressable
                  key={o.label}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setPrivate(o.value)}
                  style={{ flex: 1, minHeight: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, backgroundColor: on ? c.surface : 'transparent' }}
                >
                  {o.value ? <Icon name="lock" size={14} color={on ? c.ink : c.muted} /> : null}
                  <Txt variant="heavy" size={14} color={on ? c.ink : c.muted}>{o.label}</Txt>
                </Pressable>
              );
            })}
          </View>}
          <Txt size={13} color={c.muted}>
            {isPrivate
              ? 'Only you see it, and only you get its reminders.'
              : others > 0
                ? `Everyone in ${activeHome?.name} sees it and gets reminders.`
                : `It's shared with anyone who joins ${activeHome?.name}.`}
          </Txt>
        </View>
        {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
      </Screen>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 30, backgroundColor: c.bg, borderTopWidth: Math.max(theme.shape.borderWidth, 1), borderTopColor: c.line }}>
        <Button
          label={editing ? 'Save changes' : `Add to ${activeHome?.name ?? 'home'}`}
          busy={busy}
          disabled={!name.trim() || expiryBad || openedBad}
          onPress={save}
        />
      </View>
    </View>
  );
}
