import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { useAppStore } from '../stores/appStore';

/**
 * Hook that monitors network connectivity and updates appStore.isOnline.
 *
 * Uses a lightweight fetch-based approach to avoid requiring
 * @react-native-community/netinfo as an extra dependency.
 * Checks connectivity on mount, on app foreground, and at a regular interval.
 */
export function useNetworkStatus(): { isOnline: boolean } {
  const isOnline = useAppStore((s) => s.isOnline);
  const setOnline = useAppStore((s) => s.setOnline);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const checkConnectivity = async (): Promise<void> => {
    try {
      // Use a lightweight HEAD request to a reliable endpoint
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      await fetch('https://clients3.google.com/generate_204', {
        method: 'HEAD',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      setOnline(true);
    } catch {
      setOnline(false);
    }
  };

  useEffect(() => {
    // Check on mount
    checkConnectivity();

    // Check periodically (every 30 seconds)
    intervalRef.current = setInterval(checkConnectivity, 30000);

    // Check when app returns to foreground
    const handleAppState = (nextState: AppStateStatus): void => {
      if (nextState === 'active') {
        checkConnectivity();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppState);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      subscription.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { isOnline };
}
