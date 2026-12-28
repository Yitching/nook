import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { DeviceNotifications } from '../data/backend';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Button, Divider, Row, Toggle, Txt } from './kit';

type State =
  | { kind: 'loading' }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'ready'; enabled: boolean };

/** "Notifications on this device": the switch that makes the reminder settings below actually reach you. */
export function DeviceNotificationsRow({ notifications }: { notifications: DeviceNotifications }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const available = await notifications.availability();
      if (!available.ok) {
        if (live) setState({ kind: 'unavailable', reason: available.reason });
        return;
      }
      const enabled = await notifications.isEnabled();
      if (live) setState({ kind: 'ready', enabled });
    })().catch(() => live && setState({ kind: 'unavailable', reason: 'Couldn’t check notifications on this device.' }));
    return () => {
      live = false;
    };
  }, [notifications]);

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await fn();
      if (text) setMessage({ text, error: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Something went wrong.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (on: boolean) =>
    run(async () => {
      if (on) setMessage({ text: 'Turning on… If your phone asks, tap Allow.', error: false });
      if (on) await notifications.enable();
      else await notifications.disable();
      setState({ kind: 'ready', enabled: on });
      return on ? 'You’re set. Reminders come at about 7am.' : null;
    });

  const enabled = state.kind === 'ready' && state.enabled;
  const sub =
    state.kind === 'unavailable'
      ? state.reason
      : enabled
        ? 'Your morning reminders come here'
        : 'Turn on to get the reminders below';

  return (
    <View>
      <Divider />
      <Row>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bell" size={18} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="heavy" size={15}>Notifications on this device</Txt>
          <Txt size={12} color={c.muted}>{sub}</Txt>
        </View>
        {state.kind === 'ready' ? (
          <Toggle label="Notifications on this device" value={enabled} onChange={(v) => !busy && toggle(v)} />
        ) : null}
      </Row>
      {enabled || message ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 8 }}>
          {message ? (
            <Txt variant="bold" size={13} color={message.error ? c.danger : c.muted} accessibilityRole={message.error ? 'alert' : undefined}>
              {message.text}
            </Txt>
          ) : null}
          {enabled ? (
            <Button
              kind="quiet"
              label="Send a test notification"
              busy={busy}
              onPress={() => run(async () => { await notifications.sendTest(); return 'Sent. It should pop up in a few seconds.'; })}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
