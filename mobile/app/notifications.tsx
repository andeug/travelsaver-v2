import React, { useEffect, useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS } from '../constants/colors';
import { useNotificationsStore } from '../stores/notificationsStore';
import { Notification } from '../services/notifications';
import { useTheme } from '../contexts/ThemeContext';
import { useRefreshControl } from '../hooks/useRefreshControl';
import { ErrorFallback } from '../components/ErrorFallback';

// ── Helpers ────────────────────────────────────────────────────────────────

function getDateGroup(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const itemDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (itemDate.getTime() === today.getTime()) return 'Today';
  if (itemDate.getTime() === yesterday.getTime()) return 'Yesterday';
  return 'Earlier';
}

function getNotificationIcon(type: string): string {
  switch (type) {
    case 'booking':
      return 'airplane';
    case 'wallet':
      return 'wallet';
    case 'savings':
      return 'piggy-bank';
    case 'reward':
      return 'trophy';
    case 'community':
      return 'account-group';
    case 'promo':
      return 'tag';
    case 'system':
    default:
      return 'bell';
  }
}

function getNotificationColor(type: string): string {
  switch (type) {
    case 'booking':
      return COLORS.info;
    case 'wallet':
      return COLORS.success;
    case 'savings':
      return COLORS.accent;
    case 'reward':
      return COLORS.secondary;
    case 'community':
      return COLORS.primaryLight;
    case 'promo':
      return COLORS.error;
    case 'system':
    default:
      return COLORS.gray500;
  }
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString();
}

function getNavigationTarget(notification: Notification): string | null {
  const data = notification.data;
  switch (notification.type) {
    case 'booking':
      return data?.booking_id ? `/booking/${data.booking_id}` : '/(tabs)/destinations';
    case 'wallet':
      return '/(tabs)/wallet';
    case 'savings':
      return '/(tabs)/savings';
    case 'reward':
      return '/(tabs)/profile';
    case 'community':
      return data?.post_id ? `/community/${data.post_id}` : '/(tabs)/profile';
    default:
      return null;
  }
}

// ── Types for grouped data ─────────────────────────────────────────────────

type SectionHeader = { type: 'header'; title: string };
type NotificationItem = { type: 'item'; notification: Notification };
type ListItem = SectionHeader | NotificationItem;

// ── Filter Chip Options ─────────────────────────────────────────────────────

const FILTER_CHIPS: { key: string; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'booking', label: 'Bookings' },
  { key: 'wallet', label: 'Payments' },
  { key: 'savings', label: 'Savings' },
  { key: 'system', label: 'System' },
];

// ── Component ──────────────────────────────────────────────────────────────

export default function NotificationsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { id: deepLinkNotificationId } = useLocalSearchParams<{ id?: string }>();
  const {
    notifications,
    isLoading,
    error: notifError,
    fetchNotifications,
    markAsRead,
    markAllRead,
    unreadCount,
  } = useNotificationsStore();

  const [activeFilter, setActiveFilter] = useState('all');

  useEffect(() => {
    fetchNotifications(0);
  }, []);

  // Mark specific notification as read if id is passed via deep link
  useEffect(() => {
    if (deepLinkNotificationId && notifications.length > 0) {
      const target = notifications.find((n) => n.id === deepLinkNotificationId);
      if (target && !target.read) {
        markAsRead(deepLinkNotificationId);
      }
    }
  }, [deepLinkNotificationId, notifications, markAsRead]);

  const refreshAsync = useCallback(async () => {
    await fetchNotifications(0);
  }, [fetchNotifications]);

  const { refreshControlProps } = useRefreshControl(refreshAsync);

  const handlePress = useCallback(
    (notification: Notification) => {
      if (!notification.read) {
        markAsRead(notification.id);
      }
      const target = getNavigationTarget(notification);
      if (target) {
        router.push(target as any);
      }
    },
    [markAsRead, router]
  );

  // Filter notifications by active chip
  const filteredNotifications = useMemo(() => {
    if (activeFilter === 'all') return notifications;
    return notifications.filter((n) => n.type === activeFilter);
  }, [notifications, activeFilter]);

  // Group notifications by date
  const groupedData: ListItem[] = useMemo(() => {
    const groups: Record<string, Notification[]> = {};
    const order = ['Today', 'Yesterday', 'Earlier'];

    for (const n of filteredNotifications) {
      const group = getDateGroup(n.created_at);
      if (!groups[group]) groups[group] = [];
      groups[group].push(n);
    }

    const result: ListItem[] = [];
    for (const groupName of order) {
      const items = groups[groupName];
      if (items && items.length > 0) {
        result.push({ type: 'header', title: groupName });
        for (const item of items) {
          result.push({ type: 'item', notification: item });
        }
      }
    }
    return result;
  }, [filteredNotifications]);

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'header') {
      return (
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>{item.title}</Text>
        </View>
      );
    }

    const { notification } = item;
    const iconName = getNotificationIcon(notification.type);
    const iconColor = getNotificationColor(notification.type);

    return (
      <TouchableOpacity
        style={[styles.notificationRow, !notification.read && styles.unreadRow, { backgroundColor: theme.card, borderBottomColor: theme.border }]}
        onPress={() => handlePress(notification)}
        activeOpacity={0.7}
      >
        <View style={[styles.iconContainer, { backgroundColor: `${iconColor}15` }]}>
          <MaterialCommunityIcons name={iconName as any} size={22} color={iconColor} />
        </View>
        <View style={styles.contentContainer}>
          <View style={styles.titleRow}>
            <Text style={[styles.notifTitle, !notification.read && styles.unreadText]} numberOfLines={1}>
              {notification.title}
            </Text>
            <Text style={styles.timestamp}>{formatTime(notification.created_at)}</Text>
          </View>
          <Text style={styles.notifBody} numberOfLines={2}>
            {notification.body}
          </Text>
        </View>
        {!notification.read && <View style={styles.unreadDot} />}
      </TouchableOpacity>
    );
  };

  const keyExtractor = (item: ListItem, index: number) => {
    if (item.type === 'header') return `header-${item.title}`;
    return item.notification.id;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.gray900} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Notifications</Text>
        {unreadCount > 0 ? (
          <TouchableOpacity onPress={markAllRead} style={styles.markAllButton}>
            <Text style={styles.markAllText}>Mark All Read</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.headerPlaceholder} />
        )}
      </View>

      {/* Filter Chips */}
      <View style={[styles.filterRow, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {FILTER_CHIPS.map((chip) => (
            <TouchableOpacity
              key={chip.key}
              style={[
                styles.filterChip,
                activeFilter === chip.key && styles.filterChipActive,
              ]}
              onPress={() => setActiveFilter(chip.key)}
            >
              <Text
                style={[
                  styles.filterChipText,
                  activeFilter === chip.key && styles.filterChipTextActive,
                ]}
              >
                {chip.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {notifError && notifications.length === 0 ? (
        <ErrorFallback
          message={notifError}
          onRetry={() => fetchNotifications(0)}
        />
      ) : isLoading && notifications.length === 0 ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : notifications.length === 0 ? (
        <View style={styles.centerContainer}>
          <MaterialCommunityIcons name="bell-off-outline" size={64} color={COLORS.gray300} />
          <Text style={styles.emptyTitle}>No notifications</Text>
          <Text style={styles.emptySubtitle}>
            You're all caught up! We'll notify you when something important happens.
          </Text>
        </View>
      ) : (
        <FlatList
          data={groupedData}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl {...refreshControlProps} />}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            activeFilter !== 'all' ? (
              <View style={styles.centerContainer}>
                <MaterialCommunityIcons name="filter-off-outline" size={48} color={COLORS.gray300} />
                <Text style={styles.emptyTitle}>No {FILTER_CHIPS.find(c => c.key === activeFilter)?.label} notifications</Text>
                <Text style={styles.emptySubtitle}>Try selecting a different filter.</Text>
              </View>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.gray50,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  markAllButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  markAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  headerPlaceholder: {
    width: 80,
  },
  filterRow: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
    backgroundColor: COLORS.white,
  },
  filterScroll: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: COLORS.gray100,
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.gray600,
  },
  filterChipTextActive: {
    color: COLORS.white,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray700,
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: COLORS.gray500,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  listContent: {
    paddingBottom: 20,
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.gray500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  notificationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  unreadRow: {
    backgroundColor: `${COLORS.primary}05`,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  contentContainer: {
    flex: 1,
    marginRight: 8,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.gray900,
    flex: 1,
    marginRight: 8,
  },
  unreadText: {
    fontWeight: '700',
  },
  timestamp: {
    fontSize: 11,
    color: COLORS.gray400,
  },
  notifBody: {
    fontSize: 13,
    color: COLORS.gray500,
    lineHeight: 18,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
});
