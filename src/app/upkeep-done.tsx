import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { TextInput, View } from 'react-native';
import type { Backend } from '../data/backend';
import { personWho } from '../data/derive';
import { useNook } from '../data/NookProvider';
import { formatDay, parseUserDate, today } from '../lib/dates';
import { formatMoney, parseMoney } from '../lib/money';
import { changeRecord, recordDone } from '../lib/upkeepHistory';
import { useTheme } from '../theme/ThemeProvider';
import { DateField } from '../ui/DateField';
import { FormHeader } from '../ui/FormHeader';
import { Button, Field, Message, Screen, Toggle, Txt } from '../ui/kit';
import { PersonPicker } from '../ui/PersonPicker';
import { useToast } from '../ui/Toast';
import { useDiscardGuard } from '../ui/useDiscardGuard';

/** Records a time an upkeep job was done, or edits one when opened with &record=. */
export default function UpkeepDoneScreen() {
  const { snapshot, me, act } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const { id, record: recordId } = useLocalSearchParams<{ id?: string; record?: string }>();
  const [job] = useState(() => snapshot?.upkeep.find((u) => u.id === id && u.kind === 'task') ?? null);
  const [editing] = useState(() => job?.history.find((r) => r.id === recordId) ?? null);
  const [dateText, setDateText] = useState(formatDay(editing?.doneOn ?? today()));
  const [by, setBy] = useState<string | null>(editing ? editing.by : me);
  const [cost, setCost] = useState(editing?.costCents ? formatMoney(editing.costCents) : '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [counted, setCounted] = useState(!editing?.leaveOut);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const costField = useRef<ComponentRef<typeof TextInput>>(null);
  const dateField = useRef<ComponentRef<typeof TextInput>>(null);
  const toast = useToast();

  const doneOn = parseUserDate(dateText, { past: true });
  const costCents = parseMoney(cost);
  const costBad = cost.trim() !== '' && costCents === null;
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/chores'));
  const now = JSON.stringify([dateText, by, cost, note, counted]);
  const [start] = useState(now);
  const { requestClose, leave, discardSheet } = useDiscardGuard(now !== start, close);

  if (!job || (recordId && !editing)) {
    return (
      <Screen>
        <Message title="That’s gone" body="Someone may have removed it." action={<Button label="Back to Chores" onPress={close} />} />
      </Screen>
    );
  }

  const record = doneOn ? { doneOn, by, costCents, note: note || null, leaveOut: !counted } : null;
  const after = record && (editing ? changeRecord(job, editing.id, record) : recordDone(job, 'new', record));

  const run = async (change: (b: Backend) => Promise<void>, said: string) => {
    setBusy(true);
    setError(null);
    try {
      await act(change);
      toast({ text: said, undo: () => act((b) => b.restoreUpkeep(job.homeId, job)) });
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };
  const save = () => {
    if (!record || costBad) {
      (record ? costField : dateField).current?.focus();
      return;
    }
    return run(
      (b) => (editing ? b.updateUpkeepRecord(job.homeId, job.id, editing.id, record) : b.completeUpkeep(job.homeId, job.id, record)),
      editing ? `${job.title} history saved.` : `${job.title} done.${after?.nextDue ? ` Next due ${formatDay(after.nextDue)}.` : ''}`,
    );
  };

  return (
    <Screen padBottom={40}>
      <FormHeader title={editing ? 'Edit record' : 'Mark as done'} onClose={requestClose} />
      <Txt variant="head" size={20}>{job.title}</Txt>
      <DateField fieldRef={dateField} label="Done on" value={dateText} onChangeText={setDateText} bad={!doneOn} past />
      <PersonPicker label="Who did it or arranged it" value={by} onChange={setBy} />
      <Field ref={costField} label="Cost (optional)" value={cost} onChangeText={setCost} placeholder="$120" keyboardType="decimal-pad" maxLength={14} error={costBad ? 'Try an amount like 120 or 49.90.' : null} />
      {costCents ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Txt variant="heavy" size={15}>Count it in Spending</Txt>
            <Txt size={13} color={c.muted}>
              {counted ? `Shows under Bills${by && snapshot ? `, paid by ${personWho(snapshot, me, by)}` : ''}. Turn off if it’s already there as an expense.${snapshot?.splitCosts ? ' It isn’t split. To share it, turn this off and add it as an expense.' : ''}` : 'Only kept in this job’s history.'}
            </Txt>
          </View>
          <Toggle label="Count it in Spending" value={counted} onChange={setCounted} />
        </View>
      ) : null}
      <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="The company, or what they fixed" maxLength={200} multiline />
      {after ? (
        <Txt size={13} color={c.muted}>{after.nextDue ? `Next due ${formatDay(after.nextDue)}.` : 'It won’t come round again.'}</Txt>
      ) : null}
      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
      {discardSheet}
      <Button label={editing ? 'Save changes' : 'Mark as done'} busy={busy} onPress={save} />
      {editing ? (
        <Button kind="danger" label="Delete this record" disabled={busy} onPress={() => run((b) => b.deleteUpkeepRecord(job.homeId, job.id, editing.id), 'Record deleted.')} />
      ) : null}
    </Screen>
  );
}
