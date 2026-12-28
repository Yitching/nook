import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SignInMethods } from '../data/backend';
import { useNook } from '../data/NookProvider';
import { KITCHEN_WALL, KitchenScene } from '../ui/KitchenScene';

// Nobody is signed in yet, so there is no theme to follow: this screen has its own look.
const C = { ink: '#2B1B2E', muted: '#6B4F56', field: '#F6F1EC', button: '#F0563D', link: '#C23A22', error: '#B3261E' };
const HEAD = 'Fredoka_700Bold';
const BODY = 'Nunito_600SemiBold';
const HEAVY = 'Nunito_800ExtraBold';

type Step = 'signIn' | 'create' | 'reset' | 'resetSent';
const WIDE = 760;

export function SignIn() {
  const { backend, refresh } = useNook();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('signIn');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Android draws its status bar in the page's theme colour: match the wall while this screen is up.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const before = meta.content;
    meta.content = KITCHEN_WALL;
    return () => {
      meta.content = before;
    };
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const method = backend.signIn;
  const content = (
    <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
      {method.kind === 'demo' ? (
        <View style={{ gap: 14 }}>
          <Heading>Welcome to nook</Heading>
          <Note>This copy of nook isn’t connected to a server yet, so it runs as a demo with sample data on this device.</Note>
          <BigButton label="Continue to the demo" busy={busy} onPress={() => run(async () => { await method.start(); await refresh(); })} />
        </View>
      ) : (
        <PasswordForm method={method} step={step} setStep={(next) => { setError(null); setStep(next); }} busy={busy} run={run} refresh={refresh} />
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ marginTop: 14, fontFamily: HEAVY, fontSize: 15, lineHeight: 21, color: C.error, textAlign: 'center' }}>{error}</Text>
      ) : null}
    </View>
  );

  if (width >= WIDE) {
    const left = Math.round(width * 0.48);
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: '#FFFFFF' }}>
        <View style={{ width: left, overflow: 'hidden', backgroundColor: KITCHEN_WALL }}>
          <KitchenScene width={left} height={height} centered />
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 40 }} keyboardShouldPersistTaps="handled">
          {content}
        </ScrollView>
      </View>
    );
  }

  // Creating an account has one more box, so the picture gives up some room.
  const sceneHeight = Math.round(Math.min(width * 0.98, height * (step === 'create' ? 0.38 : 0.45)));
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: KITCHEN_WALL }}
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      bounces={false}
    >
      <KitchenScene width={width} height={sceneHeight} />
      <View
        style={{
          flexGrow: 1, marginTop: -34, paddingTop: 28, paddingHorizontal: 28, paddingBottom: insets.bottom + 28,
          backgroundColor: '#FFFFFF', borderTopLeftRadius: 36, borderTopRightRadius: 36,
        }}
      >
        {content}
      </View>
    </ScrollView>
  );
}

function PasswordForm({ method, step, setStep, busy, run, refresh }: {
  method: Extract<SignInMethods, { kind: 'password' }>;
  step: Step;
  setStep(next: Step): void;
  busy: boolean;
  run(fn: () => Promise<void>): Promise<void>;
  refresh(): Promise<void>;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const emailOk = email.includes('@');

  if (step === 'resetSent') {
    return (
      <View style={{ gap: 14 }}>
        <Heading>Check your email</Heading>
        <Note>If there’s an account for {email}, we’ve emailed it a link to choose a new password.</Note>
        <BigButton label="Back to sign in" onPress={() => setStep('signIn')} />
      </View>
    );
  }

  const emailBox = (onSubmitEditing?: () => void) => (
    <Box label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" onSubmitEditing={onSubmitEditing} />
  );

  if (step === 'reset') {
    const send = () => { if (emailOk && !busy) run(async () => { await method.sendPasswordReset(email); setStep('resetSent'); }); };
    return (
      <View style={{ gap: 14 }}>
        <Heading>Reset your password</Heading>
        {emailBox(send)}
        <BigButton label="Email me a reset link" busy={busy} disabled={!emailOk} onPress={send} />
        <TextButton label="Back to sign in" onPress={() => setStep('signIn')} />
      </View>
    );
  }

  const creating = step === 'create';
  const ready = emailOk && (creating ? password.length >= 6 && !!name.trim() : !!password);
  const submit = () => {
    if (!ready || busy) return;
    run(async () => {
      if (creating) await method.createAccount(name, email, password);
      else await method.signIn(email, password);
      await refresh();
    });
  };
  return (
    <View style={{ gap: 14 }}>
      <Heading>{creating ? 'Make yourself at home' : 'Welcome back to nook'}</Heading>
      {creating ? <Box label="Your name" value={name} onChangeText={setName} autoComplete="name" placeholder="What your housemates call you" maxLength={40} /> : null}
      {emailBox()}
      <Box
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete={creating ? 'new-password' : 'current-password'}
        placeholder={creating ? 'At least 6 characters' : ''}
        onSubmitEditing={submit}
      />
      <BigButton label={creating ? 'Create account' : 'Sign in'} busy={busy} disabled={!ready} onPress={submit} />
      <TextButton
        before={creating ? 'Already have an account?' : 'New here?'}
        label={creating ? 'Sign in' : 'Create an account'}
        onPress={() => setStep(creating ? 'signIn' : 'create')}
      />
      {creating ? null : <TextButton label="Forgot your password?" onPress={() => setStep('reset')} />}
    </View>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={{ fontFamily: HEAD, fontSize: 28, lineHeight: 33, color: C.ink, marginBottom: 2 }}>{children}</Text>;
}

function Note({ children }: { children: ReactNode }) {
  return <Text style={{ fontFamily: BODY, fontSize: 16, lineHeight: 23, color: C.muted }}>{children}</Text>;
}

function Box({ label, ...rest }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: HEAVY, fontSize: 14, color: C.ink }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#75666F"
        {...rest}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          {
            height: 54, paddingHorizontal: 18, borderRadius: 18, borderWidth: 2.5, fontFamily: 'Nunito_700Bold', fontSize: 17, color: C.ink,
            borderColor: focused ? C.button : 'transparent', backgroundColor: focused ? '#FFFFFF' : C.field,
          },
          // The coloured border already shows focus.
          Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
        ]}
      />
    </View>
  );
}

function BigButton({ label, onPress, busy, disabled }: { label: string; onPress(): void; busy?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 58, marginTop: 4, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: C.button,
        opacity: disabled || busy ? 0.55 : pressed ? 0.85 : 1,
      })}
    >
      <Text style={{ fontFamily: HEAD, fontSize: 20, color: '#FFFFFF' }}>{busy ? 'One moment…' : label}</Text>
    </Pressable>
  );
}

function TextButton({ before, label, onPress }: { before?: string; label: string; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={before ? `${before} ${label}` : label} onPress={onPress} style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: BODY, fontSize: 16, color: C.muted }}>
        {before ? `${before} ` : ''}
        <Text style={{ fontFamily: HEAVY, color: C.link }}>{label}</Text>
      </Text>
    </Pressable>
  );
}
