import { Redirect } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { useAppStore } from '../stores/appStore';
import { View, ActivityIndicator, Text } from 'react-native';

export default function Index() {
  const { isSignedIn, isLoading } = useAuth();
  const hasSeenOnboarding = useAppStore((s) => s.hasSeenOnboarding);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
        <Text style={{ fontSize: 28, fontWeight: '700', color: '#0f766e', marginBottom: 24 }}>TravelSaver</Text>
        <ActivityIndicator size="large" color="#0f766e" />
        <Text style={{ marginTop: 16, fontSize: 13, color: '#9ca3af' }}>Loading...</Text>
      </View>
    );
  }

  if (!hasSeenOnboarding) {
    return <Redirect href="/onboarding" />;
  }

  if (isSignedIn) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/auth/login" />;
}
