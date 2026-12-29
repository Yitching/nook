import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { TextInput, View } from 'react-native';
import type { Backend } from '../data/backend';
import { useNook } from '../data/NookProvider';
import { formatDay, formatShortDay, parseUserDate, today } from '../lib/dates';
import { formatMoney, parseMoney } from '../lib/money';
import { addGap, ALL_UNITS, daysAhead, gapToSave, savedGap, type Gap } from '../lib/repeat';
import { useTheme } from '../theme/ThemeProvider';
import { useAddingTo } from '../ui/AddingTo';
import { DateField } from '../ui/DateField';
import { FormHeader } from '../ui/FormHeader';
import { Button, Field, Message, Screen, Txt } from '../ui/kit';
import { useDiscardGuard } from '../ui/useDiscardGuard';
import { useToast } from '../ui/Toast';
import { PersonPicker } from '../ui/PersonPicker';
import { RepeatPicker } from '../ui/RepeatPicker';

const REPEATS: { label: string; value: Gap | null }[] = [
  { label: 'Once', value: null },
  { label: 'Every month', value: { n: 1, in: 'months' } },
  { label: 'Every 3 months', value: { n: 3, in: 'months' } },
  { label: 'Every year', value: { n: 12, in: 'months' } },
];

/** Adds a bill, or edits one when opened with ?id=. */
export default function AddBillScreen() {
  const { snapshot, me, activeHome, act } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const { id, date: onDate } = useLocalSearchParams<{ id?: string; date?: string }>();
  const [editing] = useState(() => snapshot?.bills.find((b) => b.id === id) ?? null);
  const [title, setTitle] = useState(editing?.title ?? '');
  const [amount, setAmount] = useState(editing?.amountCents ? formatMoney(editing.amountCents) : '');
  // A bill can still point at someone who has left; that becomes "Anyone".
  const [payer, setPayer] = useState<string | null>(
    editing ? (snapshot?.members.some((m) => m.userId === editing.payerId) ? editing.payerId : null) : me,
  );
  const [repeat, setRepeat] = useState<Gap | null | undefined>(editing ? savedGap(editing) : { n: 1, in: 'months' });
  const [dateText, setDateText] = useState(editing?.nextDue ? formatDay(editing.nextDue) : !editing && parseUserDate(onDate ?? '') ? formatDay(parseUserDate(onDate ?? '')!) : '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountCents = parseMoney(amount);
  const amountBad = amount.trim() !== '' && amountCents === null;
  const date = parseUserDate(dateText);
  const dateBad = dateText.trim() !== '' && !date;
  // Only a paid one-off has no date, so only that may stay empty.
  const dateMissing = !date && !(editing && editing.nextDue === null);
  const { picker, toHome, switching, saved } = useAddingTo(!!editing);
  // Someone who isn't in the home it's going into can't pay it.
  const who = snapshot?.members.some((m) => m.userId === payer) ? payer : null;
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/bills'));
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const amountField = useRef<ComponentRef<typeof TextInput>>(null);
  const dateField = useRef<ComponentRef<typeof TextInput>>(null);
  const [tried, setTried] = useState(false);
  const toast = useToast();
  const now = JSON.stringify([title, amount, payer, repeat, dateText]);
  const [start] = useState(now);
  const { requestClose, leave, discardSheet } = useDiscardGuard(now !== start, close);
  const ahead = daysAhead(3, gapToSave(repeat ?? null));
  const missing = !title.trim() ? 'Type what the bill is for first.' : amountBad ? 'Check the amount first.' : dateBad ? 'Check the date first.' : dateMissing ? 'Add when it’s next due first.' : repeat === undefined ? 'Choose how often first.' : null;

  const run = async <T,>(change: (b: Backend) => Promise<T>, said: string, undo?: (b: Backend, result: T) => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const result = await act(change);
      toast({ text: said, undo: undo && (() => act((b) => undo(b, result))) });
      saved();
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };
  const save = async () => {
    if (missing) {
      setTried(true);
      (!title.trim() ? nameField : amountBad ? amountField : dateBad || dateMissing ? dateField : null)?.current?.focus();
      return;
    }
    if (repeat === undefined || switching) return;
    // A paid one-off that now repeats comes round again after one interval.
    const nextDue = date ?? (repeat ? addGap(today(), repeat) : null);
    const details = { title, amountCents, payerId: who, ...gapToSave(repeat), nextDue };
    const homeId = activeHome!.id;
    return run<string | void>(
      (b) => (editing ? b.updateBill(editing.homeId, editing.id, details) : b.addBill(homeId, details)),
      `${title.trim()} ${editing ? 'saved' : `added${toHome}`}${nextDue ? `, due ${formatShortDay(nextDue)}` : ''}.`,
      editing ? undefined : (b, added) => b.deleteBill(homeId, added!),
    );
  };

  if (id && !editing) {
    return (
      <Screen>
        <Message title="That bill is gone" body="Someone may have deleted it." action={<Button label="Back to Bills" onPress={close} />} />
      </Screen>
    );
  }

  return (
    <Screen padBottom={40}>
      <FormHeader title={editing ? 'Edit bill' : 'Add bill'} onClose={requestClose} />
      {picker}
      <Field ref={nameField} error={tried && !title.trim() ? missing : null} label="What is it for?" value={title} onChangeText={setTitle} placeholder="Internet" maxLength={80} autoFocus={!editing} />
      <View style={{ gap: 6 }}>
        <Field label="Amount (leave empty if it varies)" value={amount} onChangeText={setAmount} placeholder="$49.90" keyboardType="decimal-pad" maxLength={14} ref={amountField} error={amountBad ? 'Try an amount like 49.90.' : null} />
      </View>
      <DateField fieldRef={dateField} problem={tried && dateMissing ? 'Add when it’s next due first.' : null} label="Next due" value={dateText} onChangeText={setDateText} bad={dateBad} />
      <RepeatPicker presets={REPEATS} units={ALL_UNITS} value={repeat} onChange={setRepeat} />
      <PersonPicker label="Who pays it" value={who} onChange={setPayer} anyone />
      <Txt size={13} color={c.muted}>{`${who ? 'They get' : 'Everyone gets'} the reminders, ${ahead === 0 ? 'when it’s due' : ahead === 1 ? 'from the day before' : `from ${ahead} days before`}.`}</Txt>
      {error || tried && missing?.startsWith('Choose') ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error ?? missing}</Txt> : null}
      {discardSheet}
      <Button label={editing ? 'Save changes' : 'Add bill'} busy={busy || switching} onPress={save} />
      {editing ? (
        <Button
          kind="danger"
          label={confirmDelete ? 'Tap again to delete for everyone' : 'Delete bill'}
          onPress={() => {
            if (busy) return;
            if (confirmDelete) run((b) => b.deleteBill(editing.homeId, editing.id), `${editing.title} deleted.`, (b) => b.addBill(editing.homeId, editing));
            else setConfirmDelete(true);
          }}
        />
      ) : null}
    </Screen>
  );
}
