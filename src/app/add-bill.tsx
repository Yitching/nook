import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { addMonths, formatDay, parseUserDate, today } from '../lib/dates';
import { formatMoney, parseMoney } from '../lib/money';
import { UPKEEP_REPEAT } from '../lib/repeat';
import { useTheme } from '../theme/ThemeProvider';
import { DateField } from '../ui/DateField';
import { FormHeader } from '../ui/FormHeader';
import { Button, Field, Message, Screen, Txt } from '../ui/kit';
import { PersonPicker } from '../ui/PersonPicker';
import { RepeatPicker } from '../ui/RepeatPicker';

const REPEATS = [
  { label: 'Once', value: null },
  { label: 'Every month', value: 1 },
  { label: 'Every 3 months', value: 3 },
  { label: 'Every year', value: 12 },
];

/** Adds a bill, or edits one when opened with ?id=. */
export default function AddBillScreen() {
  const { snapshot, me, activeHome, act } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [editing] = useState(() => snapshot?.bills.find((b) => b.id === id) ?? null);
  const [title, setTitle] = useState(editing?.title ?? '');
  const [amount, setAmount] = useState(editing?.amountCents ? formatMoney(editing.amountCents) : '');
  // A bill can still point at someone who has left; that becomes "Anyone".
  const [payer, setPayer] = useState<string | null>(
    editing ? (snapshot?.members.some((m) => m.userId === editing.payerId) ? editing.payerId : null) : me,
  );
  const [repeat, setRepeat] = useState<number | null | undefined>(editing ? editing.repeatEveryMonths : 1);
  const [dateText, setDateText] = useState(editing?.nextDue ? formatDay(editing.nextDue) : '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountCents = parseMoney(amount);
  const amountBad = amount.trim() !== '' && amountCents === null;
  const date = parseUserDate(dateText);
  const dateBad = dateText.trim() !== '' && !date;
  // Only a paid one-off has no date, so only that may stay empty.
  const dateMissing = !date && !(editing && editing.nextDue === null);
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/bills'));

  const run = async (change: Parameters<typeof act>[0]) => {
    setBusy(true);
    setError(null);
    try {
      await act(change);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };
  const save = async () => {
    if (repeat === undefined) return;
    // A paid one-off that now repeats comes round again after one interval.
    const nextDue = date ?? (repeat ? addMonths(today(), repeat) : null);
    const details = { title, amountCents, payerId: payer, repeatEveryMonths: repeat, nextDue };
    return run((b) => (editing ? b.updateBill(editing.homeId, editing.id, details) : b.addBill(activeHome!.id, details)));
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
      <FormHeader title={editing ? 'Edit bill' : 'Add bill'} onClose={close} />
      <Field label="What is it for?" value={title} onChangeText={setTitle} placeholder="Internet" maxLength={80} autoFocus={!editing} />
      <View style={{ gap: 6 }}>
        <Field label="Amount (leave empty if it varies)" value={amount} onChangeText={setAmount} placeholder="$49.90" keyboardType="decimal-pad" maxLength={14} />
        {amountBad ? <Txt variant="bold" size={13} color={c.danger}>Try an amount like 49.90.</Txt> : null}
      </View>
      <DateField label="Next due" value={dateText} onChangeText={setDateText} bad={dateBad} />
      <RepeatPicker presets={REPEATS} units={UPKEEP_REPEAT.units} max={UPKEEP_REPEAT.max} value={repeat} onChange={setRepeat} />
      <PersonPicker label="Who pays it" value={payer} onChange={setPayer} anyone />
      <Txt size={13} color={c.muted}>{payer ? 'They get the reminders, from 3 days before.' : 'Everyone gets the reminders, from 3 days before.'}</Txt>
      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
      <Button label={editing ? 'Save changes' : 'Add bill'} busy={busy} disabled={!title.trim() || amountBad || dateBad || dateMissing || repeat === undefined} onPress={save} />
      {editing ? (
        <Button
          kind="danger"
          label={confirmDelete ? 'Tap again to delete for everyone' : 'Delete bill'}
          onPress={() => {
            if (busy) return;
            if (confirmDelete) run((b) => b.deleteBill(editing.homeId, editing.id));
            else setConfirmDelete(true);
          }}
        />
      ) : null}
    </Screen>
  );
}
