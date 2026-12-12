import { useState } from 'react';
import { View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { useTheme } from '../theme/ThemeProvider';
import { Mascot } from '../ui/art';
import { Button, Card, Field, Screen, Txt } from '../ui/kit';

/** Create a home or join one. Used on first launch and from the home switcher. */
export function HomeForms({ onDone }: { onDone?: (homeId: string) => void }) {
  const { backend, setActiveHome } = useNook();
  const { theme } = useTheme();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'create' | 'join', fn: () => Promise<string>) => {
    setBusy(kind);
    setError(null);
    try {
      const id = await fn();
      await setActiveHome(id);
      onDone?.(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <Card innerStyle={{ padding: 16, gap: 12 }}>
        <Txt variant="head" size={18}>Start a home</Txt>
        <Field label="Home name" value={name} onChangeText={setName} placeholder="Family home" maxLength={60} />
        <Button label="Create home" busy={busy === 'create'} disabled={!name.trim()} onPress={() => run('create', () => backend.createHome(name))} />
      </Card>
      <Card innerStyle={{ padding: 16, gap: 12 }}>
        <Txt variant="head" size={18}>Join someone’s home</Txt>
        <Field
          label="Invite code"
          value={code}
          onChangeText={(v) => setCode(v.toUpperCase())}
          autoCapitalize="characters"
          placeholder="ABCD-2345"
          maxLength={9}
        />
        <Button label="Join home" busy={busy === 'join'} disabled={code.trim().length < 8} onPress={() => run('join', () => backend.joinHome(code))} />
      </Card>
      {error ? <Txt variant="bold" size={14} color={theme.colors.danger} accessibilityRole="alert">{error}</Txt> : null}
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
