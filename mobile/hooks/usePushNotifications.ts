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
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { NotificationsService } from '../services/notifications';
import { useAppStore } from '../stores/appStore';

// Push notifications require a development build — Expo Go SDK 53 removed support.
// Skip the entire module when running in Expo Go to avoid console errors.
const IS_EXPO_GO = Constants.appOwnership === 'expo';

let Notifications: typeof import('expo-notifications') | null = null;
if (!IS_EXPO_GO) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    Notifications = require('expo-notifications');
    Notifications?.setNotificationHandler?.({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Non-fatal — app works without push
  }
}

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
  const notificationListener = useRef<any>();
  const responseListener = useRef<any>();

  useEffect(() => {
    // Push notifications not supported in this environment (e.g. Expo Go SDK 53+)
    if (!Notifications || typeof Notifications.getPermissionsAsync !== 'function') {
      return;
    }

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
        const { status: existingStatus } = await Notifications!.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
          const { status } = await Notifications!.requestPermissionsAsync();
          finalStatus = status;
        }

        if (finalStatus !== 'granted') {
          // User denied — non-fatal, app works without push
          return;
        }

        // Get Expo push token
        const tokenData = await Notifications!.getExpoPushTokenAsync({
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
    if (typeof Notifications.addNotificationReceivedListener === 'function') {
      notificationListener.current = Notifications.addNotificationReceivedListener(
        (_notification) => {
          // Notification is already shown by the handler above; nothing extra needed
        }
      );
    }

    // Handle notification taps (app was backgrounded/closed)
    if (typeof Notifications.addNotificationResponseReceivedListener === 'function') {
      responseListener.current = Notifications.addNotificationResponseReceivedListener(
        (response: any) => {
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
    }

    return () => {
      if (notificationListener.current && typeof Notifications?.removeNotificationSubscription === 'function') {
        Notifications.removeNotificationSubscription(notificationListener.current);
      }
      if (responseListener.current && typeof Notifications?.removeNotificationSubscription === 'function') {
        Notifications.removeNotificationSubscription(responseListener.current);
      }
    };
  }, [isOnline]);
}
