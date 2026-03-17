import { Stack } from 'expo-router';

export default function WalletLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="topup" />
      <Stack.Screen name="send" />
      <Stack.Screen name="pay" />
    </Stack>
  );
}
