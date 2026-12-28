import { useEffect, useEffectEvent, useState } from 'react';
import { AppState, View } from 'react-native';
import { NotAllowedError, type DeviceNotifications } from '../data/backend';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './art';
import { Button, Divider, Row, Toggle, Txt } from './kit';

type State =
  | { kind: 'loading' }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'ready'; enabled: boolean };

const TEST_RESULT = {
  shown: 'It reached this device. Swipe down from the top to see it.',
  notShown: 'It reached this device, but the device wouldn’t show it. Check its notification settings for nook.',
  notArrived: 'Sent, but it hasn’t reached this device yet. It may be saving battery. Wait a minute, then try again.',
};

/** "Notifications on this device": the switch that makes the reminder settings below actually reach you. */
export function DeviceNotificationsRow({ notifications }: { notifications: DeviceNotifications }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<string[] | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const available = await notifications.availability();
      if (!available.ok) {
        if (live) {
          setState({ kind: 'unavailable', reason: available.reason });
          setSteps(available.steps ?? null);
        }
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
      if (e instanceof NotAllowedError) setSteps(e.steps);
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
      setSteps(null);
      setShowSteps(false);
      return on ? 'You’re set. Reminders come at about 7am.' : null;
    });

  // Back from the phone's settings: if notifications are allowed now, finish turning them on.
  const cameBack = useEffectEvent(async () => {
    if (!steps || busy) return;
    const available = await notifications.availability();
    if (!available.ok) return;
    if (await notifications.isAllowed()) await toggle(true);
    else setState({ kind: 'ready', enabled: false });
  });
  useEffect(() => {
    const check = () => void cameBack().catch(() => {});
    const sub = AppState.addEventListener('change', (next) => next === 'active' && check());
    const stop = notifications.onAllowedChange(check);
    return () => {
      sub.remove();
      stop();
    };
  }, [notifications]);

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
      {enabled || message || steps ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 8 }}>
          {message ? (
            <Txt variant="bold" size={13} color={message.error ? c.danger : c.muted} accessibilityRole={message.error ? 'alert' : undefined}>
              {message.text}
            </Txt>
          ) : null}
          {steps && !showSteps ? <Button kind="quiet" label="Show me how to allow them" onPress={() => setShowSteps(true)} /> : null}
          {steps && showSteps ? (
            <View style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: c.soft }}>
              {steps.map((step, i) => (
                <Txt key={step} variant="bold" size={14}>{`${i + 1}. ${step}`}</Txt>
              ))}
            </View>
          ) : null}
          {enabled ? (
            <Button
              kind="quiet"
              label="Send a test notification"
              busy={busy}
              onPress={() => run(async () => {
                setMessage({ text: 'Sending…', error: false });
                return TEST_RESULT[await notifications.sendTest()];
              })}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
