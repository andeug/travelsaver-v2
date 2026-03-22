import { Redirect } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { useAppStore } from '../stores/appStore';
import { SplashScreen } from '../components/SplashScreen';

export default function Index() {
  const { isSignedIn, isLoading } = useAuth();
  const hasSeenOnboarding = useAppStore((s) => s.hasSeenOnboarding);

  if (isLoading) {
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
