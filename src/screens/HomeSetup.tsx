import { useRef, useState, type ComponentRef } from 'react';
import { TextInput, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { useTheme } from '../theme/ThemeProvider';
import { Mascot } from '../ui/art';
import { Button, Card, Field, Screen, Txt } from '../ui/kit';

/** Create a home or join one. Used on first launch and from the home switcher. */
export function HomeForms({ onDone }: { onDone?: (homeId: string) => void }) {
  const { backend, setActiveHome } = useNook();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<{ kind: 'create' | 'join'; text: string } | null>(null);
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const codeField = useRef<ComponentRef<typeof TextInput>>(null);

  const run = async (kind: 'create' | 'join', missing: string | null, fn: () => Promise<string>) => {
    const field = kind === 'create' ? nameField : codeField;
    if (missing) {
      setError({ kind, text: missing });
      field.current?.focus();
      return;
    }
    setBusy(kind);
    setError(null);
    try {
      const id = await fn();
      await setActiveHome(id);
      onDone?.(id);
    } catch (e) {
      setError({ kind, text: e instanceof Error ? e.message : 'Something went wrong.' });
      field.current?.focus();
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <Card innerStyle={{ padding: 16, gap: 12 }}>
        <Txt variant="head" size={18} accessibilityRole="header" aria-level={2}>Start a home</Txt>
        <Field ref={nameField} error={error?.kind === 'create' ? error.text : null} label="Home name" value={name} onChangeText={(v) => { setName(v); setError(null); }} placeholder="Family home" maxLength={60} />
        <Button label="Create home" busy={busy === 'create'} onPress={() => run('create', name.trim() ? null : 'Type a name for your home first.', () => backend.createHome(name))} />
      </Card>
      <Card innerStyle={{ padding: 16, gap: 12 }}>
        <Txt variant="head" size={18} accessibilityRole="header" aria-level={2}>Join someone’s home</Txt>
        <Field
          ref={codeField}
          error={error?.kind === 'join' ? error.text : null}
          label="Invite code"
          value={code}
          onChangeText={(v) => { setCode(v.toUpperCase()); setError(null); }}
          autoCapitalize="characters"
          placeholder="ABCD-2345"
          maxLength={9}
        />
        <Button label="Join home" busy={busy === 'join'} onPress={() => run('join', code.trim().length < 8 ? 'Type the 8-character code you were sent.' : null, () => backend.joinHome(code))} />
      </Card>
    </View>
  );
}

export function HomeSetup() {
  const { theme } = useTheme();
  return (
    <Screen padBottom={40}>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 24 }}>
        <Mascot size={96} label="Nooky, the nook mascot" />
        <Txt variant="head" size={28} accessibilityRole="header" style={{ textAlign: 'center' }}>Welcome to nook</Txt>
        <Txt size={15} color={theme.colors.muted} style={{ textAlign: 'center' }}>
          Start a home for the people you live with, or join one with an invite code.
        </Txt>
      </View>
      <HomeForms />
    </Screen>
  );
}
