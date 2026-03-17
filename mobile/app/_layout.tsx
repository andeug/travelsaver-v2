import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AuthProvider } from '../contexts/AuthContext';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { COLORS } from '../constants/colors';

function OfflineBanner() {
  const { isOnline } = useNetworkStatus();

  if (isOnline) {
    return null;
  }

  return (
    <View style={styles.offlineBanner}>
      <MaterialCommunityIcons
        name="wifi-off"
        size={16}
        color={COLORS.white}
      />
      <Text style={styles.offlineBannerText}>
        You are offline. Some features may be unavailable.
      </Text>
    </View>
  );
}

function AppContent() {
  console.log('[RootLayout] rendering with AuthProvider');
  return (
    <AuthProvider>
      <OfflineBanner />
      <Stack
        screenOptions={{
          headerShown: false,
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="chat" />
        <Stack.Screen name="wallet" />
        <Stack.Screen name="community" />
        <Stack.Screen name="guides" />
        <Stack.Screen name="+not-found" />
      </Stack>
    </AuthProvider>
  );
}

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  offlineBanner: {
    backgroundColor: COLORS.gray700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    gap: 8,
  },
  offlineBannerText: {
    fontSize: 13,
    color: COLORS.white,
    fontWeight: '500',
  },
});
