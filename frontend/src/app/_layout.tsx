import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAuth } from '../store/auth';
import { useWishlist } from '../store/wishlist';
import { registerForPush } from '../lib/push';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const { hydrate, ready, token } = useAuth();

  useEffect(() => {
    hydrate().finally(() => SplashScreen.hideAsync().catch(() => undefined));
  }, [hydrate]);

  // Warm up per-user data once signed in; reset when signed out.
  useEffect(() => {
    if (token) {
      useWishlist.getState().load().catch(() => undefined);
      registerForPush().catch(() => undefined);
    } else {
      useWishlist.getState().clear();
    }
  }, [token]);

  if (!ready) return null;
  const loggedIn = !!token;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: '#F8FAF9' } }}>
          <Stack.Screen name="index" options={{ animation: 'fade' }} />
          <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
          <Stack.Protected guard={!loggedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={loggedIn}>
            <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
            <Stack.Screen name="product/[id]" />
            <Stack.Screen name="booking/new" />
            <Stack.Screen name="booking/[id]" />
            <Stack.Screen name="purchase/[id]" />
            <Stack.Screen name="owner/add" />
            <Stack.Screen name="owner/listings" />
            <Stack.Screen name="owner/requests" />
            <Stack.Screen name="user/[id]" />
            <Stack.Screen name="review/new" />
            <Stack.Screen name="wishlist" />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="my-reviews" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="edit-profile" />
            <Stack.Screen name="report" />
          </Stack.Protected>
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
