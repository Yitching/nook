import { useState } from 'react';
import { View } from 'react-native';
import { FriendlyError } from '../data/backend';
import { useNook } from '../data/NookProvider';
import { useTheme } from '../theme/ThemeProvider';
import { DoorwayMark } from '../ui/art';
import { Button, Field, Screen, Txt } from '../ui/kit';

export function SignIn() {
  const { backend, refresh } = useNook();
  const { theme } = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const demo = backend.mode === 'demo';

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof FriendlyError || e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen padBottom={40}>
      <View style={{ alignItems: 'center', gap: 12, paddingTop: 48, paddingBottom: 12 }}>
        <View style={{ width: 88, height: 88, borderRadius: 22, backgroundColor: '#2F6B4F', alignItems: 'center', justifyContent: 'center' }}>
          <DoorwayMark size={80} />
        </View>
        <Txt variant="head" size={40} accessibilityRole="header">nook</Txt>
        <Txt size={16} color={theme.colors.muted} style={{ textAlign: 'center' }}>
          Your home’s fridge, chores and reminders, shared with the people you live with.
        </Txt>
      </View>

      {demo ? (
        <View style={{ gap: 12 }}>
          <Txt size={14} color={theme.colors.muted} style={{ textAlign: 'center' }}>
            This copy of nook isn’t connected to a server yet, so it runs as a demo with sample data on this device.
          </Txt>
          <Button label="Continue to the demo" busy={busy} onPress={() => run(async () => { await backend.verifySignInCode('', ''); await refresh(); })} />
        </View>
      ) : !sent ? (
        <View style={{ gap: 12 }}>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="you@example.com"
          />
          <Button
            label="Send me a sign-in code"
            busy={busy}
            disabled={!email.includes('@')}
            onPress={() => run(async () => { await backend.sendSignInCode(email); setSent(true); })}
          />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Txt size={15}>We emailed a code to {email}. Enter it here.</Txt>
          <Field
            label="Code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            maxLength={8}
            placeholder="123456"
          />
          <Button
            label="Sign in"
            busy={busy}
            disabled={code.trim().length < 6}
            onPress={() => run(async () => { await backend.verifySignInCode(email, code); await refresh(); })}
          />
          <Button kind="quiet" label="Use a different email" onPress={() => { setSent(false); setCode(''); }} />
        </View>
      )}
      {error ? <Txt variant="bold" size={14} color={theme.colors.danger} accessibilityRole="alert">{error}</Txt> : null}
    </Screen>
  );
}
