import React from 'react';
import { View, Text, StyleSheet, StatusBar } from 'react-native';
import { Stack } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../contexts/AuthContext';
import { ThemeProvider, useTheme } from '../contexts/ThemeContext';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

function OfflineBanner() {
  const { isOnline } = useNetworkStatus();
  const { theme } = useTheme();

  if (isOnline) {
    return null;
  }

  return (
    <View style={[styles.offlineBanner, { backgroundColor: theme.textSecondary }]}>
      <MaterialCommunityIcons
        name="wifi-off"
        size={16}
        color="#FFFFFF"
      />
      <Text style={styles.offlineBannerText}>
        You are offline. Some features may be unavailable.
      </Text>
    </View>
  );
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
