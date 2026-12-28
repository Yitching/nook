import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { nextBillDue } from '../lib/bills';
import { formatDay, parseUserDate, today } from '../lib/dates';
import { formatMoney, parseMoney } from '../lib/money';
import { useTheme } from '../theme/ThemeProvider';
import { DateField } from '../ui/DateField';
import { FormHeader } from '../ui/FormHeader';
import { Button, Field, Message, Screen, Txt } from '../ui/kit';
import { PersonPicker } from '../ui/PersonPicker';

/** Adds an expense, edits one when opened with ?id=, or pays a bill with ?bill=. */
export default function AddExpenseScreen() {
  const { snapshot, me, activeHome, act } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const { id, bill: billId } = useLocalSearchParams<{ id?: string; bill?: string }>();
  const [editing] = useState(() => snapshot?.expenses.find((e) => e.id === id) ?? null);
  const [bill] = useState(() => snapshot?.bills.find((b) => b.id === billId && b.nextDue) ?? null);
  const startCents = editing?.amountCents ?? bill?.amountCents;
  const [title, setTitle] = useState(editing?.title ?? '');
  const [amount, setAmount] = useState(startCents ? formatMoney(startCents) : '');
  const [paidBy, setPaidBy] = useState(editing?.paidBy ?? me);
  const [dateText, setDateText] = useState(formatDay(editing?.paidOn ?? today()));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountCents = parseMoney(amount);
  const amountBad = amount.trim() !== '' && amountCents === null;
  const paidOn = parseUserDate(dateText);
  const next = bill ? nextBillDue(bill.nextDue!, bill.repeatEveryMonths, bill.dueDay) : null;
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
    if (!amountCents || !paidOn || !paidBy) return;
    const payment = { amountCents, paidBy, paidOn };
    return run((b) =>
      bill ? b.payBill(bill.homeId, bill.id, payment)
      : editing ? b.updateExpense(editing.homeId, editing.id, { ...payment, title })
      : b.addExpense(activeHome!.id, { ...payment, title }),
    );
  };

  if ((id && !editing) || (billId && !bill)) {
    return (
      <Screen>
        <Message
          title={billId ? 'That bill isn’t due' : 'That expense is gone'}
          body={billId ? 'Someone may have paid or deleted it.' : 'Someone may have deleted it.'}
          action={<Button label="Back to Bills" onPress={close} />}
        />
      </Screen>
    );
  }

  return (
    <Screen padBottom={40}>
      <FormHeader title={bill ? `Pay ${bill.title}` : editing ? 'Edit expense' : 'Add expense'} onClose={close} />
      {bill ? null : <Field label="What was it for?" value={title} onChangeText={setTitle} placeholder="Groceries" maxLength={80} autoFocus={!editing} />}
      <View style={{ gap: 6 }}>
        <Field label="Amount" value={amount} onChangeText={setAmount} placeholder="$49.90" keyboardType="decimal-pad" maxLength={14} autoFocus={!!bill && !startCents} />
        {amountBad ? <Txt variant="bold" size={13} color={c.danger}>Try an amount like 49.90.</Txt> : null}
      </View>
      <PersonPicker label="Who paid" value={paidBy} onChange={setPaidBy} />
      <DateField label="Paid on" value={dateText} onChangeText={setDateText} bad={!paidOn} />
      {bill ? (
        <Txt size={13} color={c.muted}>
          {`${next ? `Next due ${formatDay(next)}. ` : ''}nook only keeps a record. Pay the bill itself as you normally do.`}
        </Txt>
      ) : null}
      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
      <Button
        label={bill ? 'Mark as paid' : editing ? 'Save changes' : 'Add expense'}
        busy={busy}
        disabled={(!bill && !title.trim()) || !amountCents || !paidOn || !paidBy}
        onPress={save}
      />
      {editing ? (
        <Button
          kind="danger"
          label={confirmDelete ? 'Tap again to delete for everyone' : editing.billId ? 'Undo this payment' : 'Delete expense'}
          onPress={() => {
            if (busy) return;
            if (confirmDelete) run((b) => b.deleteExpense(editing.homeId, editing.id));
            else setConfirmDelete(true);
          }}
        />
      ) : null}
    </Screen>
  );
}
