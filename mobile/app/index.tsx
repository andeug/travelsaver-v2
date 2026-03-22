import { useState, useEffect } from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { useAppStore } from '../stores/appStore';
import { SplashScreen } from '../components/SplashScreen';

export default function Index() {
  const { isSignedIn, isLoading } = useAuth();
  const hasSeenOnboarding = useAppStore((s) => s.hasSeenOnboarding);
  const [storeReady, setStoreReady] = useState(false);

  // Wait for Zustand store to hydrate from AsyncStorage
  useEffect(() => {
    const timeout = setTimeout(() => setStoreReady(true), 150);
    return () => clearTimeout(timeout);
  }, []);

  if (isLoading || !storeReady) {
    return <SplashScreen />;
  }

  if (!hasSeenOnboarding) {
    return <Redirect href="/onboarding" />;
  }

  if (isSignedIn) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/auth/login" />;
}
