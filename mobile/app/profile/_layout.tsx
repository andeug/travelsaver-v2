import { Stack } from 'expo-router';

export default function ProfileLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTintColor: '#0f766e',
        headerStyle: { backgroundColor: '#fff' },
      }}
    />
  );
}
