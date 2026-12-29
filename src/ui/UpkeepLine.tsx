import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { Upkeep } from '../data/types';
import { daysBetween, formatDay, today } from '../lib/dates';
import { gapLabel, inGapLabel, savedGap } from '../lib/repeat';
import { nextUpkeepDue, upkeepDueLabel } from '../lib/upkeep';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Button, Chip, Row, Txt, type Tone } from './kit';
import { Sheet } from './Sheet';
import { afterSheet } from './sheetHistory';
import { useDo } from './Toast';
import { UpkeepHistory } from './UpkeepHistory';

function tone(u: Upkeep, days: number): Tone {
  if (u.kind === 'task' && days < 0) return 'hot';
  if (days <= 3) return 'warm';
  return 'soft';
}

function subtitle(u: Upkeep): string {
  if (u.kind === 'warranty') return u.nextDue ? `Warranty · ends ${formatDay(u.nextDue)}` : 'Warranty';
  const repeat = gapLabel(savedGap(u));
  if (!u.nextDue) return u.lastDone ? `${repeat} · done ${formatDay(u.lastDone)}` : repeat;
  return `${repeat} · due ${formatDay(u.nextDue)}${u.lastDone ? ` · last done ${formatDay(u.lastDone)}` : ''}`;
}

/** One upkeep job or warranty. Tapping it opens a sheet to mark it done, edit it or remove it. */
export function UpkeepLine({ upkeep: u, expected = false }: { upkeep: Upkeep; expected?: boolean }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(false);
  const days = u.nextDue ? daysBetween(today(), u.nextDue) : null;
  const ended = u.kind === 'warranty' && days !== null && days < 0;
  const label = expected ? 'Expected' : days === null ? (u.kind === 'task' ? 'Done' : '') : ended ? 'Ended' : upkeepDueLabel(u, days);

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${u.title}, ${subtitle(u)}, ${label}`} onPress={() => setOpen(true)}>
        <Row>
          <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={u.kind === 'warranty' ? 'shield' : 'wrench'} size={19} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="heavy" size={15}>{u.title}</Txt>
            <Txt size={13} color={c.muted}>{subtitle(u)}</Txt>
            {label ? <View style={{ marginTop: 3, alignItems: 'flex-start' }}><Chip label={label} tone={days === null || ended || expected ? 'none' : tone(u, days)} /></View> : null}
          </View>
          <Icon name="chevronRight" size={18} color={c.muted} />
        </Row>
      </Pressable>
      <UpkeepSheet upkeep={u} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

function UpkeepSheet({ upkeep: u, visible, onClose }: { upkeep: Upkeep; visible: boolean; onClose(): void }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [busy, setBusy] = useState(false);

  const change = useDo();
  const { me } = useNook();
  const go = (record = '') => { onClose(); afterSheet(() => router.push(`/upkeep-done?id=${encodeURIComponent(u.id)}${record && `&record=${encodeURIComponent(record)}`}`)); };
  const gap = savedGap(u);

  const run = async (what: 'done' | 'remove') => {
    setBusy(true);
    const next = what === 'done' ? nextUpkeepDue(u, today()) : null;
    // Close first: removing it takes this sheet away too.
    onClose();
    await change(
      (b) => (what === 'done' ? b.completeUpkeep(u.homeId, u.id, { doneOn: today(), by: me, costCents: null, note: null }) : b.deleteUpkeep(u.homeId, u.id)),
      what === 'remove' ? `${u.title} removed.${u.history.some((r) => r.costCents && !r.leaveOut) ? ' What it cost no longer counts in Spending.' : ''}` : `${u.title} done.${next ? ` Next due ${formatDay(next)}.` : ''}`,
      (b) => b.restoreUpkeep(u.homeId, u),
    );
    setBusy(false);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={u.title}>
      <Txt size={14} color={c.muted}>{subtitle(u)}</Txt>
      {u.notes ? <Txt size={15}>{u.notes}</Txt> : null}
      {u.kind === 'task' && u.nextDue ? (
        <Button
          label={gap ? `Done today · next ${inGapLabel(gap)}` : 'Done today'}
          busy={busy}
          onPress={() => run('done')}
        />
      ) : null}
      {u.kind === 'task' ? <Button kind="soft" label={u.nextDue ? 'Done, add date, cost or note' : 'Add a time it was done'} disabled={busy} onPress={() => go()} /> : null}
      {u.kind === 'task' ? <UpkeepHistory upkeep={u} onEdit={go} /> : null}
      <Button kind="quiet" label={u.kind === 'warranty' ? 'Edit warranty' : 'Edit job'} onPress={() => { onClose(); afterSheet(() => router.push(`/add-upkeep?id=${encodeURIComponent(u.id)}`)); }} />
      <Button kind="danger" label={u.kind === 'warranty' ? 'Remove warranty' : 'Remove job'} onPress={() => run('remove')} />
    </Sheet>
  );
}
