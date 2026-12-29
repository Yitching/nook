import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { TextInput, View } from 'react-native';
import type { Backend } from '../data/backend';
import { useNook } from '../data/NookProvider';
import { personWho } from '../data/derive';
import { alreadyPaid, lastPayment, nextBillDue } from '../lib/bills';
import { formatDay, formatShortDay, parseUserDate, today } from '../lib/dates';
import { formatMoney, parseMoney } from '../lib/money';
import { useTheme } from '../theme/ThemeProvider';
import { useAddingTo } from '../ui/AddingTo';
import { SplitPicker } from '../ui/SplitPicker';
import { cleanSplit } from '../lib/split';
import { DateField } from '../ui/DateField';
import { FormHeader } from '../ui/FormHeader';
import { Button, Field, Message, Screen, Txt } from '../ui/kit';
import { useDiscardGuard } from '../ui/useDiscardGuard';
import { useToast } from '../ui/Toast';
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
  const [payer, setPaidBy] = useState(editing?.paidBy ?? bill?.payerId ?? me);
  const [dateText, setDateText] = useState(formatDay(editing?.paidOn ?? today()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // null until it's changed: everyone for something new, and as it is when editing.
  const [split, setSplit] = useState<string[] | null>(null);
  const { picker, toHome, switching, saved } = useAddingTo(!!editing || !!bill);
  const members = snapshot?.members.map((m) => m.userId) ?? [];
  // After changing home, someone from the last one can't have paid.
  const paidBy = editing || members.includes(payer ?? '') ? payer : me;
  const amountCents = parseMoney(amount);
  const amountBad = amount.trim() !== '' && amountCents === null;
  const paidOn = parseUserDate(dateText, { past: true });
  const next = bill ? nextBillDue(bill.nextDue!, bill, bill.dueDay) : null;
  const [last] = useState(() => (bill && snapshot ? lastPayment(snapshot.expenses, bill.id) : null));
  const again = !!bill && alreadyPaid(bill, last, today());
  const splitting = !!snapshot?.splitCosts && members.length > 1 && !editing?.settledBy;
  const people = (split ?? (editing ? editing.splitWith ?? [] : last?.splitWith ?? members)).filter((id) => members.includes(id));
  const lastBy = last && snapshot ? personWho(snapshot, me, last.paidBy) : '';
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/bills'));
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const amountField = useRef<ComponentRef<typeof TextInput>>(null);
  const dateField = useRef<ComponentRef<typeof TextInput>>(null);
  const [tried, setTried] = useState(false);
  const toast = useToast();
  const now = JSON.stringify([title, amount, payer, dateText, split]);
  const [start] = useState(now);
  const { requestClose, leave, discardSheet } = useDiscardGuard(now !== start, close);
  const missing = !bill && !title.trim() ? 'Type what it was for first.' : !amountCents ? 'Type the amount first.' : !paidOn ? 'Check the date first.' : null;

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
      (!title.trim() && !bill ? nameField : !amountCents ? amountField : !paidOn ? dateField : null)?.current?.focus();
      return;
    }
    if (!amountCents || !paidOn || !paidBy || switching) return;
    const payment = { amountCents, paidBy, paidOn, ...(splitting && (split || !editing) ? { splitWith: cleanSplit(people, paidBy) } : null) };
    if (bill) {
      return run(
        (b) => b.payBill(bill.homeId, bill.id, payment, bill.nextDue),
        `${bill.title} paid.${next ? ` Next due ${formatShortDay(next)}.` : ''}`,
        (b, paidId) => b.deleteExpense(bill.homeId, paidId),
      );
    }
    const homeId = activeHome!.id;
    return run<string | void>(
      (b) => (editing ? b.updateExpense(editing.homeId, editing.id, { ...payment, title }) : b.addExpense(homeId, { ...payment, title })),
      `${title.trim()}, ${formatMoney(amountCents)}, ${editing ? 'saved' : `added${toHome}`}.`,
      editing ? undefined : (b, added) => b.deleteExpense(homeId, added!),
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
      <FormHeader title={bill ? `Pay ${bill.title}` : editing ? 'Edit expense' : 'Add expense'} onClose={requestClose} />
      {picker}
      {bill && last ? (
        again ? (
          <View accessibilityRole="alert" style={{ gap: 2, padding: 14, borderRadius: 16, backgroundColor: c.warmBg }}>
            <Txt variant="heavy" size={15} color={c.warmInk}>{`Already paid on ${formatShortDay(last.paidOn)}`}</Txt>
            <Txt size={14} color={c.warmInk}>{`${formatMoney(last.amountCents)}, by ${lastBy}. The next one is due ${formatDay(bill.nextDue!)}.`}</Txt>
          </View>
        ) : (
          <Txt size={14} color={c.muted}>{`Last paid ${formatShortDay(last.paidOn)}: ${formatMoney(last.amountCents)}, by ${lastBy}.`}</Txt>
        )
      ) : null}
      {bill ? null : <Field ref={nameField} error={tried && !title.trim() ? missing : null} label="What was it for?" value={title} onChangeText={setTitle} placeholder="Groceries" maxLength={80} autoFocus={!editing} />}
      <View style={{ gap: 6 }}>
        <Field label="Amount" value={amount} onChangeText={setAmount} placeholder={bill ? 'How much was it?' : '$49.90'} keyboardType="decimal-pad" maxLength={14} autoFocus={!!bill && !startCents} ref={amountField} error={amountBad ? 'Try an amount like 49.90.' : tried && !amountCents ? 'Type the amount first.' : null} />
      </View>
      <PersonPicker label="Who paid" value={paidBy} onChange={setPaidBy} />
      {splitting ? <SplitPicker value={people} onChange={setSplit} amountCents={amountCents} paidBy={paidBy} /> : null}
      {editing?.settledBy ? <Txt size={14} color={c.muted}>This has been settled up, so its amount and who paid can’t change. To change them, remove the payback under Who owes whom.</Txt> : null}
      <DateField fieldRef={dateField} label="Paid on" value={dateText} onChangeText={setDateText} bad={!paidOn} past />
      {bill ? (
        <Txt size={13} color={c.muted}>
          {`${next ? `Next due ${formatDay(next)}. ` : ''}nook only keeps a record. Pay the bill itself as you normally do.`}
        </Txt>
      ) : null}
      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
      {discardSheet}
      <Button
        kind={again ? 'soft' : 'primary'}
        label={bill ? (again ? 'Pay the next one early' : 'Mark as paid') : editing ? 'Save changes' : 'Add expense'}
        busy={busy || switching}
        onPress={save}
      />
      {editing ? (
        <Button
          kind="danger"
          label={editing.billId ? 'Undo this payment' : 'Delete expense'}
          onPress={() => {
            if (busy) return;
            run((b) => b.deleteExpense(editing.homeId, editing.id), editing.billId ? `${editing.title} payment undone.` : `${editing.title} deleted.`, (b) => {
      const { homeId, billId, title: was, amountCents: cents, paidBy: by, paidOn: day } = editing;
      // Once settled, putting it back mustn't make anyone owe it again.
      const splitWith = editing.settledBy ? null : editing.splitWith?.filter((p) => members.includes(p)) ?? null;
      return billId ? b.payBill(homeId, billId, { amountCents: cents, paidBy: by, paidOn: day, splitWith }) : b.addExpense(homeId, { title: was, amountCents: cents, paidBy: by, paidOn: day, splitWith });
    });
          }}
        />
      ) : null}
    </Screen>
  );
}
