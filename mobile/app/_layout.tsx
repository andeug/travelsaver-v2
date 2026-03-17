import React from 'react';
import { StatusBar } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AuthProvider } from '../contexts/AuthContext';
import { ErrorBoundary } from '../components/ErrorBoundary';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <ThemeProvider>
          <AuthProvider>
            <StatusBar barStyle="dark-content" />
            <Stack
              screenOptions={{
                headerShown: false,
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
              <Stack.Screen name="ai-planner" options={{ presentation: 'modal' }} />
              <Stack.Screen name="buddies" options={{ presentation: 'modal' }} />
              <Stack.Screen name="chat" options={{ presentation: 'modal' }} />
              <Stack.Screen name="checklist" options={{ presentation: 'modal' }} />
              <Stack.Screen name="compare" options={{ presentation: 'modal' }} />
              <Stack.Screen name="community" options={{ presentation: 'modal' }} />
              <Stack.Screen name="currency" options={{ presentation: 'modal' }} />
              <Stack.Screen name="guides" options={{ presentation: 'modal' }} />
              <Stack.Screen name="insurance" options={{ presentation: 'modal' }} />
              <Stack.Screen name="itinerary" options={{ presentation: 'modal' }} />
              <Stack.Screen name="notifications" />
              <Stack.Screen name="referral" options={{ presentation: 'modal' }} />
              <Stack.Screen name="share-trip" options={{ presentation: 'modal' }} />
              <Stack.Screen name="support" options={{ presentation: 'modal' }} />
              <Stack.Screen name="weather" options={{ presentation: 'modal' }} />
            </Stack>
          </AuthProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
