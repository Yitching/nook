import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { formatDay, formatShortDay, parseUserDate, today } from '../lib/dates';
import { haveAlready } from '../lib/have';
import { findProduct, rememberProduct } from '../lib/products';
import { asSeparate, countOf, separateByDefault } from '../lib/separate';
import { readAmount } from '../lib/shopping';
import { SHELF_LIFE_CHOICES, expiryDate as lastGoodDay, useBySentence as sentenceForUseBy } from '../lib/expiry';
import { useTheme } from '../theme/ThemeProvider';
import { Icon, Mascot } from '../ui/art';
import { Button, Card, Field, Message, Pill, Screen, Toggle, Txt } from '../ui/kit';
import { BarcodeScanner, canScanBarcodes } from '../ui/BarcodeScanner';
import { useAddingTo } from '../ui/AddingTo';
import { DateField, FOOD_DATES } from '../ui/DateField';
import { SeparateRow } from '../ui/SeparateRow';
import { FormHeader } from '../ui/FormHeader';
import { useDiscardGuard } from '../ui/useDiscardGuard';
import { useToast } from '../ui/Toast';

/** Adds an item, or edits one when opened with ?id=. */
export default function AddItemScreen() {
  const { snapshot, activeHome, act } = useNook();
  const { theme, fun, scale } = useTheme();
  const { width } = useWindowDimensions();
  const c = theme.colors;
  const { id, place } = useLocalSearchParams<{ id?: string; place?: string }>();
  const [editing] = useState(() => snapshot?.items.find((i) => i.id === id && i.status === 'active') ?? null);
  const [name, setName] = useState(editing?.name ?? '');
  const [quantity, setQuantity] = useState(editing?.quantity ?? '');
  const [locationId, setLocationId] = useState<string | null>(editing ? editing.locationId : snapshot?.locations.find((l) => l.id === place)?.id ?? snapshot?.locations[0]?.id ?? null);
  const [expiryText, setExpiryText] = useState(editing?.expiryDate ? formatDay(editing.expiryDate) : '');
  const [opened, setOpened] = useState(!!editing?.openedOn);
  const [openedText, setOpenedText] = useState(formatDay(editing?.openedOn ?? today()));
  const [shelfLife, setShelfLife] = useState<number>(editing?.daysGoodAfterOpening ?? 7);
  const [isPrivate, setPrivate] = useState(editing?.visibility === 'private');
  const [separate, setSeparate] = useState<boolean | null>(null);
  const [more, setMore] = useState(!!editing);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [barcode, setBarcode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { picker, toHome, switching, saved } = useAddingTo(!!editing);
  // After changing home, the same kind of place there.
  const [kind, setKind] = useState(snapshot?.locations.find((l) => l.id === locationId)?.kind);
  const places = snapshot?.locations ?? [];
  const inPlace = locationId === null || places.some((l) => l.id === locationId) ? locationId : (places.find((l) => l.kind === kind) ?? places[0])?.id ?? null;
  const expiryDate = parseUserDate(expiryText);
  const openedOn = opened ? parseUserDate(openedText, { past: true }) : null;
  const expiryBad = expiryText.trim() !== '' && !expiryDate;
  const openedBad = opened && !openedOn;
  // "Rice 5kg" can go in the first box, as it can on the shopping list.
  const read = !editing && !quantity.trim() ? readAmount(name) : { name: name.trim(), quantity: quantity.trim() || null };
  const several = editing ? null : countOf(read.quantity);
  const apart = !!several && (separate ?? separateByDefault(read.name, read.quantity));
  const have = editing || !snapshot ? null : haveAlready(read.name, snapshot.items);
  const missing = !name.trim() ? 'Type a name first.' : expiryBad || openedBad ? 'Check the date first.' : null;
  const others = (snapshot?.members.length ?? 1) - 1;

  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/stock'));
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const toast = useToast();
  const [start] = useState(() => JSON.stringify([name, quantity, expiryText, opened, openedText, shelfLife, locationId]));
  const { requestClose, leave, discardSheet } = useDiscardGuard(
    editing ? start !== JSON.stringify([name, quantity, expiryText, opened, openedText, shelfLife, locationId]) : !!name.trim() || !!expiryText.trim(),
    close,
  );

  const onBarcode = async (code: string) => {
    setScanning(false);
    setBarcode(code);
    setScanNote('Looking it up…');
    const found = await findProduct(code);
    // Keep whatever was typed while it was looking.
    if (found) setName((now) => (now === name ? found : now));
    setScanNote(found ? 'Found it. Change the name if you like.' : 'We don’t know this one yet. Type its name and nook will remember it on this device.');
  };

  const save = async () => {
    if (missing) {
      setError(missing);
      if (!name.trim()) nameField.current?.focus();
      return;
    }
    if (switching) return;
    setBusy(true);
    setError(null);
    try {
      // An unopened item can already know how long it lasts once open; keep that.
      const daysGoodAfterOpening = opened ? shelfLife : editing && !editing.openedOn ? editing.daysGoodAfterOpening : null;
      const details = { name: read.name, ...(read.quantity !== (editing?.quantity ?? null) ? { quantity: read.quantity } : null), locationId: inPlace, expiryDate, openedOn, daysGoodAfterOpening };
      await act(async (b) => {
        if (editing) await b.updateItem(editing.homeId, editing.id, details);
        else {
          const item = { ...details, private: isPrivate };
          await b.putAway(activeHome!.id, apart ? asSeparate(item) : [item], []);
        }
      });
      if (barcode) await rememberProduct(barcode, read.name);
      const useBy = lastGoodDay({ expiryDate, openedOn, daysGoodAfterOpening });
      toast({ text: `${read.name}${!editing && !apart && read.quantity ? ` (${read.quantity})` : ''} ${editing ? 'saved' : apart ? `added as ${several.count} items` : `added${toHome}`}${useBy ? `, use by ${formatShortDay(useBy)}` : ''}.` });
      saved();
      leave();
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
      <Screen padBottom={24}>
      <FormHeader title={editing ? 'Edit item' : 'Add item'} onClose={requestClose} />
        {picker}

        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 8 }}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 170 }}>
              <Field ref={nameField} label="Name" value={name} onChangeText={(v) => { setName(v); setError(null); }} error={error === 'Type a name first.' ? error : null} placeholder="Sunscreen SPF 50" maxLength={80} autoFocus={!editing} />
            </View>
            <View style={{ width: Math.round(96 * scale) }}>
              <Field label="How many" accessibilityLabel="How many (optional)" value={quantity} onChangeText={setQuantity} maxLength={30} />
            </View>
          </View>
          {have ? <Txt variant="bold" size={14} color={c.warmInk} accessibilityLiveRegion="polite">{have}.</Txt> : null}
          {several ? <View style={{ paddingTop: 6 }}><SeparateRow name={read.name} count={several.count} value={apart} onChange={setSeparate} /></View> : null}
          {canScanBarcodes && !editing ? (
            <Pressable accessibilityRole="button" onPress={() => { setScanNote(null); setScanning(true); }} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' }}>
              <Icon name="barcode" size={20} color={c.link} />
              <Txt variant="heavy" size={15} color={c.link}>Scan a barcode</Txt>
            </Pressable>
          ) : null}
          {scanNote ? <Txt size={13} color={c.muted} accessibilityLiveRegion="polite">{scanNote}</Txt> : null}
        </View>

        <View style={{ gap: 8 }}>
          <Txt variant="heavy" size={15}>Where is it?</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {snapshot?.locations.map((l) => (
              <View key={l.id} style={width < 375 ? { flexGrow: 1, flexBasis: '45%' } : null}>
                <Pill compact label={l.name} selected={inPlace === l.id} onPress={() => { setLocationId(l.id); setKind(l.kind); }} />
              </View>
            ))}
          </View>
        </View>

        <DateField
          label="Use by (optional)"
          value={expiryText}
          onChangeText={setExpiryText}
          bad={expiryBad}
          quick={FOOD_DATES}
          note={expiryDate && expiryDate < today() ? `${formatDay(expiryDate)} has already passed. Is that right?` : null}
        />

        {more ? null : (
          <Pressable accessibilityRole="button" aria-expanded={false} onPress={() => setMore(true)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt variant="heavy" size={15} color={c.link} style={{ flex: 1 }}>More options: opened, private</Txt>
            <Icon name="chevronDown" size={18} color={c.link} />
          </Pressable>
        )}

        {more ? <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
            <View style={{ flex: 1 }}>
              <Txt variant="heavy" size={15}>Already opened</Txt>
              <Txt size={13} color={c.muted}>{apart ? 'Only one of them will be marked open' : 'Lots of things expire sooner once open'}</Txt>
            </View>
            <Toggle label="Already opened" value={opened} onChange={setOpened} />
          </View>
          {opened ? (
            <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 10 }}>
              <DateField label="Opened on" value={openedText} onChangeText={setOpenedText} bad={openedBad} past />
              <Txt variant="heavy" size={14}>Good for once open</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {SHELF_LIFE_CHOICES.map((s) => (
                  <Pill key={s.days} compact label={s.label} selected={shelfLife === s.days} onPress={() => setShelfLife(s.days)} />
                ))}
              </View>
            </View>
          ) : null}
        </Card> : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: c.warmBg }}>
          {fun ? <Mascot size={40} /> : <Icon name="today" size={18} color={c.warmInk} />}
          <Txt variant="bold" size={14} color={c.warmInk} style={{ flex: 1 }}>
            {sentenceForUseBy({ expiryDate, openedOn, daysGoodAfterOpening: opened ? shelfLife : null })}
          </Txt>
        </View>

        {more ? <View style={{ gap: 8 }}>
          <Txt variant="heavy" size={15}>Who can see it</Txt>
          {editing ? null : <View accessibilityRole="radiogroup" accessibilityLabel="Who can see it" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: c.track }}>
            {[
              { label: 'Everyone here', value: false },
              { label: 'Only me', value: true },
            ].map((o) => {
              const on = isPrivate === o.value;
              return (
                <Pressable
                  key={o.label}
                  accessibilityRole="radio"
                  aria-checked={on}
                  onPress={() => setPrivate(o.value)}
                  style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, backgroundColor: on ? c.surface : 'transparent' }}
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
        </View> : null}
        {error && error !== 'Type a name first.' ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
      </Screen>
      {discardSheet}

      {scanning ? <BarcodeScanner onClose={() => setScanning(false)} onCode={onBarcode} /> : null}

      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, backgroundColor: c.bg, borderTopWidth: Math.max(theme.shape.borderWidth, 1), borderTopColor: c.line }}>
        <Button
          label={editing ? 'Save changes' : `Add to ${activeHome?.name ?? 'home'}`}
          busy={busy || switching}
          onPress={save}
        />
      </View>
    </View>
  );
}
