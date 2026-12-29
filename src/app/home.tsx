import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Share, View } from 'react-native';
import { DemoBackend } from '../data/demo';
import { homeProgress } from '../data/derive';
import { useNook } from '../data/NookProvider';
import type { Member, ReminderSettings } from '../data/types';
import { useTheme } from '../theme/ThemeProvider';
import { Crown, Icon } from '../ui/art';
import { Button, Card, Chip, Divider, Field, Row, Screen, SectionTitle, Toggle, Txt } from '../ui/kit';
import { FormHeader } from '../ui/FormHeader';
import { DeviceNotificationsRow } from '../ui/DeviceNotificationsRow';
import { Avatar } from '../ui/parts';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';

const REMINDERS: { key: keyof ReminderSettings; label: string; sub: string }[] = [
  { key: 'notifyExpiry', label: 'Expiring items', sub: 'A morning digest, 3 days ahead' },
  { key: 'notifyChores', label: 'Chores', sub: 'Only ones assigned to you' },
  { key: 'notifyUpkeep', label: 'Upkeep & warranties', sub: 'Aircon servicing, warranties ending' },
  { key: 'notifyBills', label: 'Bills', sub: 'Ones you pay, or anyone can, 3 days ahead' },
];

export default function HomeSettingsScreen() {
  const { backend, snapshot, me, activeHome, act, refresh } = useNook();
  const { theme, fun } = useTheme();
  const c = theme.colors;
  const toast = useToast();
  const [code, setCode] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!snapshot || !me || !activeHome) return null;
  const mine = snapshot.members.find((m) => m.userId === me);
  const owner = activeHome.myRole === 'owner';
  const points = homeProgress(snapshot, me).leaderboard;
  const top = points[0]?.points ? points[0].userId : null;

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

  const setReminder = (key: keyof ReminderSettings, value: boolean) =>
    run(() => act((b) => b.updateMyReminders(activeHome.id, { [key]: value })));

  const shareCode = async () => {
    const message = `Join ${activeHome.name} on nook with this code: ${code}`;
    if (Platform.OS !== 'web' || typeof navigator.share === 'function') {
      // Closing the share menu counts as an error, and needs no message.
      await Share.share({ message }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      toast({ text: 'Copied. Paste it into a message to them.' });
    } catch {
      toast({ text: 'Couldn’t copy it. Read the code out, or type it into a message.' });
    }
  };

  return (
    <Screen padBottom={40}>
      <FormHeader title="Home" onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} back />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ gap: 2, flex: 1 }}>
          <Txt variant="head" size={30} accessibilityRole="header" aria-level={2}>{activeHome.name}</Txt>
          <Pressable accessibilityRole="button" onPress={() => router.push('/homes')} style={{ minHeight: 44, minWidth: 48, justifyContent: 'center', alignSelf: 'flex-start' }}><Txt variant="heavy" size={15} color={c.link}>Switch home</Txt></Pressable>
        </View>
        {owner ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Rename home"
            onPress={() => { setNewName(activeHome.name); setRenaming(true); }}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: Math.max(theme.shape.borderWidth, 1), borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="pencil" size={18} />
          </Pressable>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle>{fun ? 'Members · chore chart' : 'Members'}</SectionTitle>
        <Card>
          {snapshot.members.map((m: Member, i) => {
            const pts = points.find((p) => p.userId === m.userId)?.points ?? 0;
            const isMe = m.userId === me;
            return (
              <View key={m.userId}>
                {i > 0 ? <Divider /> : null}
                <Row style={{ flexWrap: 'wrap' }}>
                  <Avatar name={isMe ? 'You' : m.displayName} index={i} />
                  <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 60, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Txt variant="heavy" size={15}>{isMe ? 'You' : m.displayName}</Txt>
                    {fun && top === m.userId ? <Crown /> : null}
                  </View>
                  {fun ? <Chip label={`${pts} pts`} tone="ok" /> : null}
                  {m.role === 'owner' ? <Chip label="Owner" tone="soft" /> : !fun ? <Txt variant="bold" size={13} color={c.muted}>Member</Txt> : null}
                </Row>
              </View>
            );
          })}
          <Divider />
          <View style={{ padding: 14, gap: 10 }}>
            {code ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <View
                    accessible
                    accessibilityLabel={`Invite code ${code}`}
                    style={{ flexGrow: 1, flexBasis: 150, minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.muted, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}
                  >
                    <Txt variant="heavy" size={17} style={{ letterSpacing: 2 }} selectable>{code}</Txt>
                  </View>
                  <Button
                    label="Share"
                    style={{ minHeight: 44 }}
                    onPress={shareCode}
                  />
                </View>
                <Txt size={13} color={c.muted}>They open nook and type it under “Join someone’s home”. It works for 7 days.</Txt>
              </>
            ) : (
              <Button
                label="Invite someone"
                busy={busy}
                onPress={() => run(async () => setCode(await backend.createInvite(activeHome.id)))}
              />
            )}
          </View>
        </Card>
      </View>

      {snapshot.members.length > 1 && snapshot.billsReady && (owner || snapshot.splitCosts) ? (
        <View style={{ gap: 8 }}>
          <SectionTitle>Money</SectionTitle>
          <Card>
            <Row>
              <View style={{ flex: 1 }}>
                <Txt variant="heavy" size={15}>Who owes whom</Txt>
                <Txt size={13} color={c.muted}>{owner ? 'Split expenses and bills between you, then settle up. This is for everyone in this home.' : 'On for everyone here. An owner can turn it off.'}</Txt>
              </View>
              {owner ? (
                <Toggle
                  label="Keep track of who owes whom"
                  value={snapshot.splitCosts}
                  onChange={(on) => run(async () => {
                    await act((b) => b.setSplitCosts(activeHome.id, on));
                    toast({ text: on ? 'On. You’ll see it under Bills.' : 'Off. Nothing is deleted, so you can turn it back on.' });
                  })}
                />
              ) : <Chip label="On" tone="soft" />}
            </Row>
          </Card>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <SectionTitle>Just for you</SectionTitle>
        <Card>
          <Link href="/appearance" asChild>
            <Pressable accessibilityRole="button" accessibilityLabel={`Look and feel, ${theme.name}`}>
              <Row>
                <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="palette" size={18} />
                </View>
                <Txt variant="heavy" size={15} style={{ flex: 1 }}>{'Look & feel'}</Txt>
                <Txt variant="bold" size={14} color={c.muted}>{theme.name}</Txt>
                <Icon name="chevronRight" size={18} color={c.muted} />
              </Row>
            </Pressable>
          </Link>
          {backend.connections ? (
            <>
              <Divider />
              <Link href="/connected-apps" asChild>
                <Pressable accessibilityRole="button" accessibilityLabel="Connected apps">
                  <Row>
                    <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="link" size={18} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt variant="heavy" size={15}>Connected apps</Txt>
                      <Txt size={13} color={c.muted}>Count what you pay here in your own budget</Txt>
                    </View>
                    <Icon name="chevronRight" size={18} color={c.muted} />
                  </Row>
                </Pressable>
              </Link>
            </>
          ) : null}
        </Card>
      </View>

      <View style={{ gap: 8 }}>
        <SectionTitle>Remind me about</SectionTitle>
        <Card>
          {backend.notifications ? <DeviceNotificationsRow notifications={backend.notifications} /> : null}
          {REMINDERS.filter((r) => r.key !== 'notifyBills' || snapshot.billsReady).map((r, i) => (
            <View key={r.key}>
              {i > 0 || backend.notifications ? <Divider /> : null}
              <Row>
                <View style={{ flex: 1 }}>
                  <Txt variant="heavy" size={15}>{r.label}</Txt>
                  <Txt size={13} color={c.muted}>{r.sub}</Txt>
                </View>
                <Toggle label={`Remind me about ${r.label.toLowerCase()}`} value={!!mine?.[r.key]} onChange={(v) => setReminder(r.key, v)} />
              </Row>
            </View>
          ))}
        </Card>
      </View>

      {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}

      <View style={{ gap: 4 }}>
        <Button kind="danger" label={`Leave ${activeHome.name}`} onPress={() => setConfirmLeave(true)} />
        <Button kind="quiet" label="Sign out" onPress={() => backend.signOut()} />
        {backend instanceof DemoBackend ? (
          <Button kind="quiet" label="Reset demo data" onPress={() => run(async () => { await (backend as DemoBackend).reset(); await refresh(); })} />
        ) : null}
      </View>

      <Sheet visible={renaming} onClose={() => setRenaming(false)} title="Rename home">
        <Field label="Home name" value={newName} onChangeText={setNewName} maxLength={60} autoFocus />
        <Button
          label="Save"
          busy={busy}
          disabled={!newName.trim()}
          onPress={() => run(async () => { await act((b) => b.renameHome(activeHome.id, newName)); setRenaming(false); toast({ text: `Renamed to ${newName.trim()}.` }); })}
        />
      </Sheet>

      <Sheet visible={confirmLeave} onClose={() => setConfirmLeave(false)} title={`Leave ${activeHome.name}?`}>
        <Txt size={15} color={c.muted}>
          You’ll stop seeing its stock, chores and reminders. Your private items stay hidden from everyone else. You can come back with a new invite code.
        </Txt>
        {error ? <Txt variant="bold" size={14} color={c.danger} accessibilityRole="alert">{error}</Txt> : null}
        <Button label={`Stay in ${activeHome.name}`} onPress={() => setConfirmLeave(false)} />
        <Button
          kind="danger"
          label="Leave home"
          busy={busy}
          onPress={() => run(async () => { await act((b) => b.leaveHome(activeHome.id)); setConfirmLeave(false); toast({ text: `You’ve left ${activeHome.name}.` }); })}
        />
      </Sheet>
    </Screen>
  );
}
