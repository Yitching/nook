import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import type { LedgerStatus } from '../data/backend';
import { useNook } from '../data/NookProvider';
import { useTheme } from '../theme/ThemeProvider';
import { FormHeader } from '../ui/FormHeader';
import { Button, Card, Chip, Field, Message, Screen, Txt } from '../ui/kit';

const LAZY_LEDGER = 'https://finance-tracker-pi-jade.vercel.app';

/** Other apps each person can link to their own nook account. */
export default function ConnectedAppsScreen() {
  const { backend } = useNook();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  return (
    <Screen padBottom={40}>
      <FormHeader title="Connected apps" onClose={close} back />
      {backend.connections ? (
        <LazyLedger />
      ) : (
        <Message title="Not available here" body="Connecting apps works in the nook web app once you’re signed in." />
      )}
    </Screen>
  );
}

function LazyLedger() {
  const { backend } = useNook();
  const { theme } = useTheme();
  const c = theme.colors;
  const apps = backend.connections!;
  const [status, setStatus] = useState<LedgerStatus | null>(null);
  const [code, setCode] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await apps.ledgerStatus();
      setError(null);
      setStatus(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }, [apps]);
  useEffect(() => {
    // load() only sets state after awaiting the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const run = async (change: () => Promise<void>, next: LedgerStatus) => {
    setBusy(true);
    setError(null);
    try {
      await change();
      setStatus(next);
      setCode('');
      setConfirming(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card innerStyle={{ padding: 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Txt size={30} accessibilityElementsHidden aria-hidden>🪙</Txt>
        <View style={{ flex: 1 }}>
          <Txt variant="heavy" size={17}>Lazy Ledger</Txt>
          <Txt size={13} color={c.muted}>Your own expense tracker and daily budget</Txt>
        </View>
        {status === 'connected' ? <Chip label="Connected" tone="ok" /> : status === 'broken' ? <Chip label="Stopped" tone="hot" /> : null}
      </View>

      <Txt size={14} color={c.muted}>
        Bills and expenses you paid, in all your homes, go to your Lazy Ledger Inbox to confirm. What other people paid is never sent, and nobody here can see your ledger.
      </Txt>

      {status === null ? (
        error ? <Button kind="quiet" label="Try again" onPress={load} /> : <ActivityIndicator color={c.primary} />
      ) : status === 'connected' ? (
        <>
          <Txt size={14}>Expenses added from the day you connected are sent. Editing or deleting one here changes it there too.</Txt>
          <Button label="Open Lazy Ledger" onPress={() => Linking.openURL(LAZY_LEDGER)} />
          <Button
            kind="danger"
            label={confirming ? 'Tap again to disconnect' : 'Disconnect'}
            onPress={() => (confirming ? run(() => apps.disconnectLedger(), 'off') : setConfirming(true))}
          />
        </>
      ) : (
        <>
          {status === 'broken' ? <Txt variant="bold" size={14} color={c.danger}>The old code stopped working. Make a new one in Lazy Ledger and paste it here.</Txt> : null}
          <View style={{ gap: 6 }}>
            <Txt size={14}>1. Open Lazy Ledger and go to Settings → Connected apps.</Txt>
            <Txt size={14}>2. Tap Connect nook, then Copy code.</Txt>
            <Txt size={14}>3. Come back and paste it here.</Txt>
          </View>
          <Button kind="quiet" label="Open Lazy Ledger" onPress={() => Linking.openURL(LAZY_LEDGER)} />
          <Field label="Connect code" value={code} onChangeText={setCode} placeholder="ll_app_…" autoCapitalize="none" autoCorrect={false} autoComplete="off" />
          <Button label="Connect" busy={busy} disabled={!code.trim()} onPress={() => run(() => apps.connectLedger(code), 'connected')} />
          <Txt size={13} color={c.muted}>No Lazy Ledger account? Ask the person who set it up for an invite code.</Txt>
        </>
      )}
      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
    </Card>
  );
}
