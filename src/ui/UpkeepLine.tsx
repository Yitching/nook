import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { Upkeep } from '../data/types';
import { daysBetween, formatDay, today } from '../lib/dates';
import { inMonthsLabel, repeatMonthsLabel, upkeepDueLabel } from '../lib/upkeep';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Button, Chip, Row, Txt, type Tone } from './kit';
import { Sheet } from './Sheet';

function tone(u: Upkeep, days: number): Tone {
  if (u.kind === 'task' && days < 0) return 'hot';
  if (days <= 3) return 'warm';
  return 'soft';
}

function subtitle(u: Upkeep): string {
  if (u.kind === 'warranty') return u.nextDue ? `Warranty · ends ${formatDay(u.nextDue)}` : 'Warranty';
  const repeat = repeatMonthsLabel(u.repeatEveryMonths);
  if (!u.nextDue) return u.lastDone ? `${repeat} · done ${formatDay(u.lastDone)}` : repeat;
  return `${repeat} · ${formatDay(u.nextDue)}`;
}

/** One upkeep job or warranty. Tapping it opens a sheet to mark it done, edit it or remove it. */
export function UpkeepLine({ upkeep: u }: { upkeep: Upkeep }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(false);
  const days = u.nextDue ? daysBetween(today(), u.nextDue) : null;
  const ended = u.kind === 'warranty' && days !== null && days < 0;
  const label = days === null ? (u.kind === 'task' ? 'Done' : '') : ended ? 'Ended' : upkeepDueLabel(u, days);

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${u.title}, ${subtitle(u)}, ${label}`} onPress={() => setOpen(true)}>
        <Row>
          <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={u.kind === 'warranty' ? 'shield' : 'wrench'} size={19} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="heavy" size={15}>{u.title}</Txt>
            <Txt size={12} color={c.muted}>{subtitle(u)}</Txt>
            {label ? <View style={{ marginTop: 3 }}><Chip label={label} tone={days === null || ended ? 'none' : tone(u, days)} /></View> : null}
          </View>
          <Icon name="chevronRight" size={18} color={c.muted} />
        </Row>
      </Pressable>
      <UpkeepSheet upkeep={u} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

function UpkeepSheet({ upkeep: u, visible, onClose }: { upkeep: Upkeep; visible: boolean; onClose(): void }) {
  const { act } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (change: Parameters<typeof act>[0]) => {
    setBusy(true);
    setError(null);
    try {
      await act(change);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={u.title}>
      <Txt size={14} color={c.muted}>{subtitle(u)}</Txt>
      {u.notes ? <Txt size={15}>{u.notes}</Txt> : null}
      {u.kind === 'task' && u.nextDue ? (
        <Button
          label={u.repeatEveryMonths ? `Done today · next ${inMonthsLabel(u.repeatEveryMonths)}` : 'Done today'}
          busy={busy}
          onPress={() => run((b) => b.completeUpkeep(u.homeId, u.id))}
        />
      ) : null}
      <Button kind="quiet" label="Edit" onPress={() => { onClose(); router.push(`/add-upkeep?id=${encodeURIComponent(u.id)}`); }} />
      <Button kind="danger" label={u.kind === 'warranty' ? 'Remove warranty' : 'Remove job'} onPress={() => run((b) => b.deleteUpkeep(u.homeId, u.id))} />
      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
    </Sheet>
  );
}
