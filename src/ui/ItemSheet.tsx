import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { StockRow } from '../data/derive';
import { useNook } from '../data/NookProvider';
import { formatDay, formatShortDay, today } from '../lib/dates';
import { expiryDate as lastGoodDay, SHELF_LIFE_CHOICES } from '../lib/expiry';
import { lastsOnceOpen, rememberedOpenDays, rememberOpenDays } from '../lib/opened';
import { countOf, separateByDefault, splitItem, unsplitItem } from '../lib/separate';
import { useTheme } from '../theme/ThemeProvider';
import { Button, Pill, Txt } from './kit';
import { describeItem } from './parts';
import { Sheet } from './Sheet';
import { afterSheet } from './sheetHistory';
import { useDo } from './Toast';

/** What to do with something in stock: used up, binned, edited or deleted. */
export function ItemSheet({ row, onClose }: { row: StockRow | null; onClose(): void }) {
  const { snapshot } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const change = useDo();
  const [busy, setBusy] = useState(false);
  // The item being opened, while choosing how long it lasts.
  const [opening, setOpening] = useState<{ id: string; usual: number | null } | null>(null);
  if (!row || !snapshot) return <Sheet visible={false} onClose={onClose} title="">{null}</Sheet>;

  const { item } = row;
  const listed = snapshot.listItems.some((l) => !l.checked && l.name.trim().toLowerCase() === item.name.trim().toLowerCase());
  const several = countOf(item.quantity);
  const oneOf = several && separateByDefault(item.name, item.quantity) ? several.count : null;
  const startOpening = async () => {
    const usual = lastsOnceOpen(item, snapshot.items) ?? (await rememberedOpenDays(item.name));
    setOpening({ id: item.id, usual });
  };
  const markOpened = async (days: number | null) => {
    setBusy(true);
    const { homeId, id, name, locationId, expiryDate } = item;
    const opened = { ...item, openedOn: today(), daysGoodAfterOpening: days };
    const useBy = lastGoodDay(opened);
    const ok = await change(
      async (b) => {
        if (oneOf) return splitItem(b, opened);
        await b.updateItem(homeId, id, { name, locationId, expiryDate, openedOn: opened.openedOn, daysGoodAfterOpening: days });
        return [];
      },
      `${oneOf ? `One ${name}` : name} opened${useBy ? `, use by ${formatShortDay(useBy)}` : ''}.`,
      (b, added) => unsplitItem(b, item, added),
    );
    setBusy(false);
    if (!ok) return;
    if (days) rememberOpenDays(name, days);
    setOpening(null);
    onClose();
  };
  const split = async () => {
    setBusy(true);
    const ok = await change(
      (b) => splitItem(b, item),
      `${item.name} is now ${several?.count} items.${item.openedOn ? ' Only one is marked open.' : ''}`,
      (b, added) => unsplitItem(b, item, added),
    );
    setBusy(false);
    if (ok) onClose();
  };
  const finish = async (how: 'used' | 'binned' | 'deleted', buyAgain = false) => {
    setBusy(true);
    const { homeId, id, name } = item;
    const ok = await change(
      async (b) => {
        await b.finishItem(homeId, id, how);
        return buyAgain && !listed ? b.addListItem(homeId, name, item.quantity) : undefined;
      },
      how === 'deleted' ? `${name} deleted.` : how === 'binned' ? `${name} binned.` : buyAgain ? `${name} used up, and on the shopping list.` : `${name} used up.`,
      async (b, lineId) => {
        await b.restoreItem(homeId, item);
        if (lineId) await b.deleteListItem(homeId, lineId);
      },
    );
    setBusy(false);
    if (ok) onClose();
  };

  if (opening?.id === item.id) {
    const { usual } = opening;
    const known = SHELF_LIFE_CHOICES.find((s) => s.days === usual)?.label ?? `${usual} days`;
    return (
      <Sheet visible onClose={() => { setOpening(null); onClose(); }} title={`${item.name}, opened today`}>
        <Txt size={15} color={c.muted}>
          {`How long is it good for once open?${item.expiryDate ? ' If the date on the pack comes first, nook uses that.' : ''}${oneOf ? ` Only one of the ${oneOf} will be marked open.` : ''}`}
        </Txt>
        {usual ? <Button label={`${known}, like last time`} busy={busy} onPress={() => markOpened(usual)} /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SHELF_LIFE_CHOICES.filter((s) => s.days !== usual).map((s) => <Pill key={s.days} compact label={s.label} onPress={() => { if (!busy) markOpened(s.days); }} />)}
        </View>
        <Button kind="soft" label={item.expiryDate ? 'Just use the date on the pack' : 'I’m not sure'} disabled={busy} onPress={() => markOpened(null)} />
        <Button kind="quiet" label="Back" disabled={busy} onPress={() => setOpening(null)} />
      </Sheet>
    );
  }

  return (
    <Sheet visible onClose={onClose} title={item.name}>
      <Txt size={15} color={c.muted}>
        {item.quantity ? `${item.quantity} · ` : ''}{describeItem(row)}
        {row.useBy ? ` · use by ${formatDay(row.useBy)}` : ''}
        {item.visibility === 'private' ? ' · only you can see this' : ''}
      </Txt>
      <Button label="Used it up" busy={busy} onPress={() => finish('used')} />
      {item.openedOn ? null : <Button kind="soft" label={oneOf ? 'Opened one today' : 'Opened it today'} disabled={busy} onPress={startOpening} />}
      <Button kind="soft" label={listed ? 'Used it up (already on the list)' : 'Used it up, buy again'} disabled={busy} onPress={() => finish('used', true)} />
      {item.visibility === 'private' && !listed ? <Txt size={13} color={c.muted}>Buying again puts its name on the shopping list, which everyone in the home sees.</Txt> : null}
      <Button kind="soft" label="It went in the bin" disabled={busy} onPress={() => finish('binned')} />
      {several ? <Button kind="soft" label={`Track all ${several.count} separately`} disabled={busy} onPress={split} /> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Button
          kind="quiet"
          label="Edit"
          onPress={() => {
            onClose();
            afterSheet(() => router.push(`/add-item?id=${encodeURIComponent(item.id)}`));
          }}
        />
        <Button kind="danger" label="Delete" disabled={busy} onPress={() => finish('deleted')} />
      </View>
    </Sheet>
  );
}
