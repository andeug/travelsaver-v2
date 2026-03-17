import { useState, useCallback } from 'react';
import { COLORS } from '../constants/colors';

interface RefreshControlProps {
  refreshing: boolean;
  onRefresh: () => void;
  tintColor: string;
  colors: string[];
}

interface UseRefreshControlResult {
  refreshing: boolean;
  refreshControlProps: RefreshControlProps;
}

/**
 * Reusable pull-to-refresh hook.
 *
 * @param refreshFn - Async function to call when the user pulls to refresh.
 * @returns An object containing the refreshing state and props to spread onto a RefreshControl.
 *
 * @example
 * const { refreshControlProps } = useRefreshControl(fetchData);
 * <ScrollView refreshControl={<RefreshControl {...refreshControlProps} />} />
 */
export function useRefreshControl(
  refreshFn: () => Promise<void>
): UseRefreshControlResult {
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshFn();
    } catch (error) {
      console.error('[useRefreshControl] Refresh failed:', error);
    } finally {
      setRefreshing(false);
    }
  }, [refreshFn]);

  return {
    refreshing,
    refreshControlProps: {
      refreshing,
      onRefresh,
      tintColor: COLORS.primary,
      colors: [COLORS.primary],
    },
  };
}
