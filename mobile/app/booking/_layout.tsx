import { Stack } from 'expo-router';

export default function BookingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="accommodation" />
      <Stack.Screen name="review" />
      <Stack.Screen name="payment" />
      <Stack.Screen name="confirmation" />
      <Stack.Screen name="detail" />
      <Stack.Screen name="timeline" />
      <Stack.Screen name="group" />
    </Stack>
  );
}
