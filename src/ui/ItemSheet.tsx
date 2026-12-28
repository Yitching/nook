import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { StockRow } from '../data/derive';
import { useNook } from '../data/NookProvider';
import { formatDay } from '../lib/dates';
import { useTheme } from '../theme/ThemeProvider';
import { Button, Txt } from './kit';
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
  if (!row || !snapshot) return <Sheet visible={false} onClose={onClose} title="">{null}</Sheet>;

  const { item } = row;
  const listed = snapshot.listItems.some((l) => !l.checked && l.name.trim().toLowerCase() === item.name.trim().toLowerCase());
  const finish = async (how: 'used' | 'binned' | 'delete', buyAgain = false) => {
    setBusy(true);
    const { homeId, id, name } = item;
    const ok = await change(
      async (b) => {
        if (how === 'delete') return void (await b.deleteItem(homeId, id));
        await b.finishItem(homeId, id, how);
        return buyAgain && !listed ? b.addListItem(homeId, name, null) : undefined;
      },
      how === 'delete' ? `${name} deleted.` : how === 'binned' ? `${name} binned.` : buyAgain ? `${name} used up, and on the shopping list.` : `${name} used up.`,
      async (b, lineId) => {
        await b.restoreItem(homeId, item);
        if (lineId) await b.deleteListItem(homeId, lineId);
      },
    );
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet visible onClose={onClose} title={item.name}>
      <Txt size={15} color={c.muted}>
        {describeItem(row)}
        {row.useBy ? ` · use by ${formatDay(row.useBy)}` : ''}
        {item.visibility === 'private' ? ' · only you can see this' : ''}
      </Txt>
      <Button label="Used it up" busy={busy} onPress={() => finish('used')} />
      <Button kind="soft" label={listed ? 'Used it up (already on the list)' : 'Used it up, buy again'} disabled={busy} onPress={() => finish('used', true)} />
      {item.visibility === 'private' && !listed ? <Txt size={13} color={c.muted}>Buying again puts its name on the shopping list, which everyone in the home sees.</Txt> : null}
      <Button kind="soft" label="It went in the bin" disabled={busy} onPress={() => finish('binned')} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Button
          kind="quiet"
          label="Edit"
          onPress={() => {
            onClose();
            afterSheet(() => router.push(`/add-item?id=${encodeURIComponent(item.id)}`));
          }}
        />
        <Button kind="danger" label="Delete" disabled={busy} onPress={() => finish('delete')} />
      </View>
    </Sheet>
  );
}
