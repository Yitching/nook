import { Component, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

const KEY = 'nook.reloadedAt';

/**
 * Whether a page's file couldn't be loaded. It happens when nook was open while
 * a new version came out (the old files are gone), or with no connection.
 */
export function isMissingPage(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /loading module|unknown module|unexpected token '?<|dynamically imported module|asyncrequireerror/i.test(text);
}

/** Reloads into the newest version, unless that was only just tried. */
function reloadOnce(): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    if (Date.now() - Number(window.sessionStorage.getItem(KEY) ?? 0) < 20_000) return false;
    window.sessionStorage.setItem(KEY, `${Date.now()}`);
  } catch {
    return false; // Can't remember trying, so don't risk going round and round.
  }
  window.location.reload();
  return true;
}

type State = { problem: null | 'reloading' | 'missing' | 'crash' };

/** Never a blank screen: gets the newest version when a page is missing, and otherwise says what to do. */
export class CrashGuard extends Component<{ children: ReactNode }, State> {
  state: State = { problem: null };

  static getDerivedStateFromError(error: unknown): State {
    return { problem: isMissingPage(error) ? 'missing' : 'crash' };
  }

  componentDidCatch(error: unknown) {
    if (isMissingPage(error) && reloadOnce()) this.setState({ problem: 'reloading' });
  }

  private go = (home: boolean) => {
    if (Platform.OS !== 'web') this.setState({ problem: null });
    else if (home) window.location.assign('/');
    else window.location.reload();
  };

  render() {
    const { problem } = this.state;
    if (!problem) return this.props.children;
    // Plain colours and fonts: the theme may be what failed.
    const button = (label: string, main: boolean, onPress: () => void) => (
      <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 52, alignSelf: 'stretch', borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: main ? '#2F6B4F' : '#E3EEE6' }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: main ? '#FFFFFF' : '#1F2A24' }}>{label}</Text>
      </Pressable>
    );
    return (
      <View role="main" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#F6F5F0' }}>
        {problem === 'reloading' ? (
          <Text accessibilityLiveRegion="polite" style={{ fontSize: 16, color: '#1F2A24' }}>Getting the newest nook…</Text>
        ) : (
          <View accessibilityRole="alert" style={{ width: '100%', maxWidth: 420, gap: 12 }}>
            <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: '700', color: '#1F2A24' }}>
              {problem === 'missing' ? 'This page didn’t load' : 'Something went wrong'}
            </Text>
            <Text style={{ fontSize: 16, lineHeight: 23, color: '#1F2A24' }}>
              {problem === 'missing' ? 'Check your internet connection, then try again. What you’ve saved is safe.' : 'What you’ve saved is safe. If this keeps happening, tell whoever set up nook what you tapped.'}
            </Text>
            {button('Try again', true, () => this.go(false))}
            {button('Go to Today', false, () => this.go(true))}
          </View>
        )}
      </View>
    );
  }
}
