import React, { useRef, useEffect } from 'react';
import { View, Text, StyleSheet, StatusBar, Animated } from 'react-native';
import { Stack } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../contexts/AuthContext';
import { ThemeProvider, useTheme } from '../contexts/ThemeContext';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { useOfflineQueue } from '../hooks/useOfflineQueue';

function OfflineBanner() {
  const { isOnline } = useNetworkStatus();
  const { theme } = useTheme();
  const { pendingCount } = useOfflineQueue();

  const visible = !isOnline || pendingCount > 0;
  const translateY = useRef(new Animated.Value(-50)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: visible ? 0 : -50,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: visible ? 1 : 0,
        duration: 280,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible]);

  if (!visible) return null;

  const bgColor = !isOnline ? theme.textSecondary : '#0F766E';
  const icon = !isOnline ? 'wifi-off' : 'cloud-sync';
  const message = !isOnline
    ? 'You are offline. Some features may be unavailable.'
    : `Syncing ${pendingCount} pending action${pendingCount !== 1 ? 's' : ''}…`;

  return (
    <Animated.View style={[styles.offlineBanner, { backgroundColor: bgColor, opacity, transform: [{ translateY }] }]}>
      <MaterialCommunityIcons name={icon} size={16} color="#FFFFFF" />
      <Text style={styles.offlineBannerText}>{message}</Text>
    </Animated.View>
  );
}

function AppServices() {
  // Initialise push notifications and offline queue — hooks only, no UI
  usePushNotifications();
  return null;
}

function ThemedStack() {
  const { theme } = useTheme();

  return (
    <>
      <StatusBar barStyle={theme.statusBar} backgroundColor={theme.background} />
      <OfflineBanner />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="booking" />
        <Stack.Screen name="destination" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="wallet" />
        <Stack.Screen name="ai-planner" />
        <Stack.Screen name="buddies" />
        <Stack.Screen name="chat" />
        <Stack.Screen name="checklist" />
        <Stack.Screen name="compare" />
        <Stack.Screen name="community" />
        <Stack.Screen name="currency" />
        <Stack.Screen name="guides" />
        <Stack.Screen name="insurance" />
        <Stack.Screen name="itinerary" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="referral" />
        <Stack.Screen name="share-trip" />
        <Stack.Screen name="support" />
        <Stack.Screen name="weather" />
        <Stack.Screen name="+not-found" />
      </Stack>
    </>
  );
}

function AppContent() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppServices />
        <ThemedStack />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <AppContent />
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    gap: 8,
  },
  offlineBannerText: {
    fontSize: 13,
    color: '#FFFFFF',
    fontWeight: '500',
  },
});
