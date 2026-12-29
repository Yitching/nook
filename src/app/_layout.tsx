import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NookProvider, useNook } from '../data/NookProvider';
import { FONT_MAP, ThemeProvider, useTheme } from '../theme/ThemeProvider';
import { Button, Message, Screen } from '../ui/kit';
import { HomeSetup } from '../screens/HomeSetup';
import { CrashGuard } from '../ui/CrashGuard';
import { ToastProvider } from '../ui/Toast';
import { SignIn } from '../screens/SignIn';
import { fixKeyboard } from '../lib/keyboard';
import { registerServiceWorker } from '../lib/serviceWorker';

export default function RootLayout() {
  useEffect(() => {
    registerServiceWorker();
    return fixKeyboard();
  }, []);
  const [fontsLoaded, fontError] = useFonts(FONT_MAP);
  return (
    <CrashGuard>
      <SafeAreaProvider>
        <NookProvider>
          <ThemeProvider>
            {fontsLoaded || fontError ? <ToastProvider><Gate /></ToastProvider> : <Loading />}
          </ThemeProvider>
        </NookProvider>
      </SafeAreaProvider>
    </CrashGuard>
  );
}

function Loading() {
  const { theme } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.bg }}>
      <ActivityIndicator color={theme.colors.primary} />
    </View>
  );
}

function Gate() {
  const { status, error, refresh } = useNook();
  const { theme } = useTheme();
  // On the web, colour the page itself too: it shows around the phone's home bar.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.style.backgroundColor = theme.colors.bg;
    document.body.style.backgroundColor = theme.colors.bg;
  }, [theme.colors.bg]);
  const bar = <StatusBar style={theme.dark ? 'light' : 'dark'} />;

  if (status === 'loading') return <Loading />;
  if (status === 'signedOut') return <>{bar}<SignIn /></>;
  if (status === 'noHomes') return <>{bar}<HomeSetup /></>;
  if (status === 'error') {
    return (
      <Screen>
        {bar}
        <Message
          title="nook couldn't load"
          body={error ?? 'Something went wrong.'}
          action={<Button label="Try again" onPress={refresh} style={{ alignSelf: 'stretch', marginTop: 12 }} />}
        />
      </Screen>
    );
  }
  return (
    <>
      {bar}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add-item" options={{ presentation: 'modal' }} />
        <Stack.Screen name="add-chore" options={{ presentation: 'modal' }} />
        <Stack.Screen name="add-upkeep" options={{ presentation: 'modal' }} />
        <Stack.Screen name="upkeep-done" options={{ presentation: 'modal' }} />
        <Stack.Screen name="put-away" options={{ presentation: 'modal' }} />
        <Stack.Screen name="removed" />
        <Stack.Screen name="home" />
        <Stack.Screen name="connected-apps" />
        <Stack.Screen name="add-bill" options={{ presentation: 'modal' }} />
        <Stack.Screen name="add-expense" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settle-up" options={{ presentation: 'modal' }} />
        <Stack.Screen name="all-homes" />
        <Stack.Screen name="homes" options={{ presentation: 'transparentModal', animation: 'fade' }} />
        <Stack.Screen name="appearance" />
      </Stack>
    </>
  );
}
