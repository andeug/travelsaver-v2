/**
 * usePushNotifications
 *
 * Registers the device for push notifications (Expo push tokens) and wires
 * incoming notification handlers. Call once from the root layout.
 *
 * - Requests permission on first mount
 * - Registers the Expo push token with the backend
 * - Handles foreground notification display
 * - Handles notification tap → navigates to the correct screen
 */

import { useEffect, useRef } from 'react';
import { Platform, Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { NotificationsService } from '../services/notifications';
import { useAppStore } from '../stores/appStore';

// Configure how notifications appear when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Map a notification payload to a navigation route.
 * Returns null if the notification has no actionable deep link.
 */
function getRouteFromNotification(data?: Record<string, any>): string | null {
  if (!data) return null;
  const type = data.type as string | undefined;
  switch (type) {
    case 'booking':
      return data.booking_id ? `/booking/detail?id=${data.booking_id}` : '/(tabs)';
    case 'wallet':
      return '/(tabs)/wallet';
    case 'savings':
      return data.goal_id ? `/savings/${data.goal_id}` : '/(tabs)/savings';
    case 'reward':
      return '/profile/rewards';
    case 'community':
      return data.post_id ? `/community?post=${data.post_id}` : '/(tabs)';
    case 'support':
      return data.ticket_id ? `/support?ticket=${data.ticket_id}` : '/support';
    default:
      return '/notifications';
  }
}

export function usePushNotifications(): void {
  const router = useRouter();
  const isOnline = useAppStore((s) => s.isOnline);
  const notificationListener = useRef<Notifications.Subscription>();
  const responseListener = useRef<Notifications.Subscription>();

  useEffect(() => {
    // Android requires a notification channel
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('default', {
        name: 'TravelSaver',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#0F766E',
      });
    }

    const registerPushToken = async () => {
      try {
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          finalStatus = status;
        }

        if (finalStatus !== 'granted') {
          // User denied — non-fatal, app works without push
          return;
        }

        // Get Expo push token
        const tokenData = await Notifications.getExpoPushTokenAsync({
          projectId: undefined, // Uses app.json projectId automatically
        });

        if (tokenData.data && isOnline) {
          await NotificationsService.registerPushToken(tokenData.data);
        }
      } catch (err) {
        // Non-fatal — push notifications are optional
        console.warn('[PushNotifications] Registration failed:', err);
      }
    };

    registerPushToken();

    // Handle notifications received while app is in foreground
    notificationListener.current = Notifications.addNotificationReceivedListener(
      (_notification) => {
        // Notification is already shown by the handler above; nothing extra needed
      }
    );

    // Handle notification taps (app was backgrounded/closed)
    responseListener.current = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data as Record<string, any> | undefined;
        const route = getRouteFromNotification(data);
        if (route) {
          // Small delay to allow app to fully mount before navigating
          setTimeout(() => {
            try {
              router.push(route as any);
            } catch {
              // Ignore navigation errors (e.g. if screen doesn't exist)
            }
          }, 300);
        }
      }
    );

    return () => {
      if (notificationListener.current) {
        Notifications.removeNotificationSubscription(notificationListener.current);
      }
      if (responseListener.current) {
        Notifications.removeNotificationSubscription(responseListener.current);
      }
    };
  }, [isOnline]);
}
