import { useState } from 'react';
import { View } from 'react-native';
import { FriendlyError, type SignInMethods } from '../data/backend';
import { useNook } from '../data/NookProvider';
import { useTheme } from '../theme/ThemeProvider';
import { DoorwayMark } from '../ui/art';
import { Button, Field, Screen, Txt } from '../ui/kit';

export function SignIn() {
  const { backend, refresh } = useNook();
  const { theme } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const method = backend.signIn;
  const form = { busy, run, refresh, clearError: () => setError(null) };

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

      {method.kind === 'demo' ? (
        <View style={{ gap: 12 }}>
          <Txt size={14} color={theme.colors.muted} style={{ textAlign: 'center' }}>
            This copy of nook isn’t connected to a server yet, so it runs as a demo with sample data on this device.
          </Txt>
          <Button label="Continue to the demo" busy={busy} onPress={() => run(async () => { await method.start(); await refresh(); })} />
        </View>
      ) : method.kind === 'email-code' ? (
        <EmailCodeForm {...form} method={method} />
      ) : (
        <PasswordForm {...form} method={method} />
      )}
      {error ? <Txt variant="bold" size={14} color={theme.colors.danger} accessibilityRole="alert">{error}</Txt> : null}
    </Screen>
  );
}

type FormProps<K extends SignInMethods['kind']> = {
  method: Extract<SignInMethods, { kind: K }>;
  busy: boolean;
  run(fn: () => Promise<void>): Promise<void>;
  refresh(): Promise<void>;
  clearError(): void;
};

function EmailCodeForm({ method, busy, run, refresh, clearError }: FormProps<'email-code'>) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);

  if (!sent) {
    return (
      <View style={{ gap: 12 }}>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" />
        <Button
          label="Send me a sign-in code"
          busy={busy}
          disabled={!email.includes('@')}
          onPress={() => run(async () => { await method.sendCode(email); setSent(true); })}
        />
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <Txt size={15}>We emailed a code to {email}. Enter it here.</Txt>
      <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={8} placeholder="123456" />
      <Button
        label="Sign in"
        busy={busy}
        disabled={code.trim().length < 6}
        onPress={() => run(async () => { await method.verifyCode(email, code); await refresh(); })}
      />
      <Button kind="quiet" label="Use a different email" onPress={() => { setSent(false); setCode(''); clearError(); }} />
    </View>
  );
}

function PasswordForm({ method, busy, run, refresh, clearError }: FormProps<'password'>) {
  const { theme } = useTheme();
  const [step, setStepState] = useState<'signIn' | 'create' | 'reset' | 'resetSent'>('signIn');
  const setStep = (next: typeof step) => {
    clearError();
    setStepState(next);
  };
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const emailOk = email.includes('@');

  const emailField = (
    <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" />
  );

  if (step === 'resetSent') {
    return (
      <View style={{ gap: 12 }}>
        <Txt size={15}>If there’s an account for {email}, we’ve emailed it a link to choose a new password.</Txt>
        <Button label="Back to sign in" onPress={() => setStep('signIn')} />
      </View>
    );
  }

  if (step === 'reset') {
    return (
      <View style={{ gap: 12 }}>
        <Txt variant="head" size={20} accessibilityRole="header">Reset your password</Txt>
        {emailField}
        <Button label="Email me a reset link" busy={busy} disabled={!emailOk} onPress={() => run(async () => { await method.sendPasswordReset(email); setStep('resetSent'); })} />
        <Button kind="quiet" label="Back to sign in" onPress={() => setStep('signIn')} />
      </View>
    );
  }

  const creating = step === 'create';
  return (
    <View style={{ gap: 12 }}>
      <Txt variant="head" size={20} accessibilityRole="header">{creating ? 'Create your account' : 'Sign in'}</Txt>
      {creating ? (
        <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" placeholder="What your housemates call you" maxLength={40} />
      ) : null}
      {emailField}
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete={creating ? 'new-password' : 'current-password'}
        placeholder={creating ? 'At least 6 characters' : ''}
      />
      {creating ? (
        <Button
          label="Create account"
          busy={busy}
          disabled={!emailOk || password.length < 6 || !name.trim()}
          onPress={() => run(async () => { await method.createAccount(name, email, password); await refresh(); })}
        />
      ) : (
        <Button
          label="Sign in"
          busy={busy}
          disabled={!emailOk || !password}
          onPress={() => run(async () => { await method.signIn(email, password); await refresh(); })}
        />
      )}
      <Button kind="quiet" label={creating ? 'I already have an account' : 'New here? Create an account'} onPress={() => setStep(creating ? 'signIn' : 'create')} />
      {!creating ? (
        <Txt size={14} color={theme.colors.link} accessibilityRole="button" onPress={() => setStep('reset')} style={{ textAlign: 'center' }}>
          Forgot your password?
        </Txt>
      ) : null}
    </View>
  );
}
