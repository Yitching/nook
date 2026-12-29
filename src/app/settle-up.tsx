import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { TextInput } from 'react-native';
import { personWho } from '../data/derive';
import { useNook } from '../data/NookProvider';
import { formatDay, parseUserDate, today } from '../lib/dates';
import { formatMoney, parseMoney } from '../lib/money';
import { balances, debts } from '../lib/split';
import { useTheme } from '../theme/ThemeProvider';
import { DateField } from '../ui/DateField';
import { FormHeader } from '../ui/FormHeader';
import { Button, Field, Message, Screen, Txt } from '../ui/kit';
import { useToast } from '../ui/Toast';
import { useDiscardGuard } from '../ui/useDiscardGuard';

/** Records that someone paid back all or some of what they owe. */
export default function SettleUpScreen() {
  const { snapshot, me, activeHome, act } = useNook();
  const c = useTheme().theme.colors;
  const { from, to } = useLocalSearchParams<{ from?: string; to?: string }>();
  const [debt] = useState(() => (snapshot ? debts(balances(snapshot.openSplits, snapshot.settlements.filter((p) => !p.settledBy))).find((d) => d.from === from && d.to === to) ?? null : null));
  const [amount, setAmount] = useState(debt ? formatMoney(debt.cents) : '');
  const [dateText, setDateText] = useState(formatDay(today()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountField = useRef<ComponentRef<typeof TextInput>>(null);
  const dateField = useRef<ComponentRef<typeof TextInput>>(null);
  const toast = useToast();
  const now = JSON.stringify([amount, dateText]);
  const [start] = useState(now);
  const close = (): void => (router.canGoBack() ? router.back() : router.replace('/bills'));
  const { requestClose, leave, discardSheet } = useDiscardGuard(now !== start, close);

  if (!snapshot || !activeHome || !debt) {
    return (
      <Screen>
        <Message title="Nothing to settle" body="Someone may have just recorded it." action={<Button label="Back to Bills" onPress={close} />} />
      </Screen>
    );
  }

  const cents = parseMoney(amount);
  const paidOn = parseUserDate(dateText, { past: true });
  const bad = !cents ? 'Try an amount like 49.90.' : cents > debt.cents ? `That’s more than the ${formatMoney(debt.cents)} owed.` : null;
  const payer = personWho(snapshot, me, debt.from);
  const Payer = payer === 'you' ? 'You' : payer;
  const payee = personWho(snapshot, me, debt.to);

  const save = async () => {
    if (bad || !paidOn) return (bad ? amountField : dateField).current?.focus();
    setBusy(true);
    setError(null);
    try {
      const id = await act((b) => b.settleUp(activeHome.id, { from: debt.from, to: debt.to, amountCents: cents!, paidOn }));
      const left = debt.cents - cents!;
      toast({ text: `${Payer} paid ${payee} ${formatMoney(cents!)}. ${left ? `${formatMoney(left)} still to go.` : 'That’s settled.'}`, undo: () => act((b) => b.undoSettleUp(activeHome.id, id)) });
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  };

  return (
    <Screen padBottom={40}>
      <FormHeader title="Settle up" onClose={requestClose} />
      <Txt variant="head" size={20}>{`${Payer} ${payer === 'you' ? 'owe' : 'owes'} ${payee} ${formatMoney(debt.cents)}`}</Txt>
      <Field ref={amountField} label="How much was paid back?" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={14} error={bad} />
      <DateField fieldRef={dateField} label="Paid on" value={dateText} onChangeText={setDateText} bad={!paidOn} past />
      <Txt size={13} color={c.muted}>nook only keeps a record. Send the money as you normally do.</Txt>
      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
      {discardSheet}
      <Button label="Mark as paid back" busy={busy} onPress={save} />
    </Screen>
  );
}
