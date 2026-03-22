import React, { useEffect, useCallback, useMemo, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Animated,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Swipeable } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../constants/colors';
import { useNotificationsStore } from '../stores/notificationsStore';
import { Notification } from '../services/notifications';
import { useTheme } from '../contexts/ThemeContext';
import { useRefreshControl } from '../hooks/useRefreshControl';
import { ErrorFallback } from '../components/ErrorFallback';
import { SkeletonLoader } from '../components/SkeletonLoader';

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

// ── Swipeable Notification Row ──────────────────────────────────────────────

function SwipeableNotificationRow({
  notification,
  index,
  onPress,
  onDelete,
  onMarkRead,
  theme,
  isDark,
}: {
  notification: Notification;
  index: number;
  onPress: (n: Notification) => void;
  onDelete: (id: string) => void;
  onMarkRead: (id: string) => void;
  theme: any;
  isDark: boolean;
}) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;
  const rowHeight = useRef(new Animated.Value(1)).current;
  const swipeableRef = useRef<Swipeable>(null);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        delay: Math.min(index * 50, 300),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 350,
        delay: Math.min(index * 50, 300),
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const iconName = getNotificationIcon(notification.type);
  const iconColor = getNotificationColor(notification.type);

  const handleDelete = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    swipeableRef.current?.close();
    // Animate row removal
    Animated.timing(rowHeight, {
      toValue: 0,
      duration: 250,
      useNativeDriver: false,
    }).start(() => {
      onDelete(notification.id);
    });
  };

  const handleMarkRead = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    swipeableRef.current?.close();
    if (!notification.read) {
      onMarkRead(notification.id);
    }
  };

  const renderRightActions = (_progress: Animated.AnimatedInterpolation<number>, dragX: Animated.AnimatedInterpolation<number>) => {
    return (
      <View style={styles.swipeActionsRight}>
        {!notification.read && (
          <TouchableOpacity
            style={[styles.swipeAction, { backgroundColor: COLORS.info }]}
            onPress={handleMarkRead}
          >
            <MaterialCommunityIcons name="email-open-outline" size={20} color={COLORS.white} />
            <Text style={styles.swipeActionText}>Read</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.swipeAction, { backgroundColor: COLORS.error }]}
          onPress={handleDelete}
        >
          <MaterialCommunityIcons name="trash-can-outline" size={20} color={COLORS.white} />
          <Text style={styles.swipeActionText}>Delete</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY }], overflow: 'hidden' }}>
      <Swipeable
        ref={swipeableRef}
        renderRightActions={renderRightActions}
        overshootRight={false}
        friction={2}
      >
        <TouchableOpacity
          style={[
            styles.notificationRow,
            { backgroundColor: theme.card, borderBottomColor: theme.border },
          ]}
          onPress={() => onPress(notification)}
          activeOpacity={0.7}
        >
          {/* Unread left gradient hint */}
          {!notification.read && (
            <LinearGradient
              colors={[`${theme.primary}20`, 'transparent']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.unreadGradientHint}
            />
          )}
          <View style={[styles.iconContainer, { backgroundColor: `${iconColor}15` }]}>
            <MaterialCommunityIcons name={iconName as any} size={22} color={iconColor} />
          </View>
          <View style={styles.contentContainer}>
            <View style={styles.titleRow}>
              <Text
                style={[
                  styles.notifTitle,
                  { color: theme.text },
                  !notification.read && styles.unreadText,
                ]}
                numberOfLines={1}
              >
                {notification.title}
              </Text>
              <Text style={[styles.timestamp, { color: theme.textSecondary }]}>
                {formatTime(notification.created_at)}
              </Text>
            </View>
            <Text style={[styles.notifBody, { color: theme.textSecondary }]} numberOfLines={2}>
              {notification.body}
            </Text>
          </View>
          {!notification.read && <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} />}
        </TouchableOpacity>
      </Swipeable>
    </Animated.View>
  );
}

// ── Component ──────────────────────────────────────────────────────────────

export default function NotificationsScreen() {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const { id: deepLinkNotificationId } = useLocalSearchParams<{ id?: string }>();
  const {
    notifications,
    isLoading,
    error: notifError,
    fetchNotifications,
    markAsRead,
    markAllRead,
    deleteNotification,
    clearAllNotifications,
    unreadCount,
  } = useNotificationsStore();

  const [activeFilter, setActiveFilter] = useState('all');
  const [selectedNotification, setSelectedNotification] = useState<Notification | null>(null);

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
      setSelectedNotification(notification);
    },
    [markAsRead]
  );

  const handleGoToAction = useCallback(() => {
    if (!selectedNotification) return;
    const target = getNavigationTarget(selectedNotification);
    setSelectedNotification(null);
    if (target) {
      router.push(target as any);
    }
  }, [selectedNotification, router]);

  const handleDelete = useCallback(
    (id: string) => {
      deleteNotification(id);
    },
    [deleteNotification]
  );

  const handleMarkRead = useCallback(
    (id: string) => {
      markAsRead(id);
    },
    [markAsRead]
  );

  const handleClearAll = useCallback(() => {
    Alert.alert(
      'Clear All Notifications',
      'Are you sure you want to delete all notifications? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete All',
          style: 'destructive',
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            clearAllNotifications();
          },
        },
      ]
    );
  }, [clearAllNotifications]);

  // Count notifications per type for badge display
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: notifications.length };
    for (const n of notifications) {
      counts[n.type] = (counts[n.type] || 0) + 1;
    }
    return counts;
  }, [notifications]);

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

  // Track item index for animation staggering
  let itemIndex = 0;

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'header') {
      return (
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>{item.title}</Text>
        </View>
      );
    }

    const currentIndex = itemIndex++;
    return (
      <SwipeableNotificationRow
        notification={item.notification}
        index={currentIndex}
        onPress={handlePress}
        onDelete={handleDelete}
        onMarkRead={handleMarkRead}
        theme={theme}
        isDark={isDark}
      />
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
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Notifications</Text>
        {notifications.length > 0 ? (
          <View style={styles.headerActions}>
            {unreadCount > 0 && (
              <TouchableOpacity onPress={markAllRead} style={styles.markAllButton}>
                <Text style={[styles.markAllText, { color: theme.primary }]}>Mark All Read</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={handleClearAll} style={styles.clearAllButton}>
              <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.error || COLORS.error} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.headerPlaceholder} />
        )}
      </View>

      {/* Swipe hint for first-time users */}
      {notifications.length > 0 && notifications.length <= 3 && (
        <View style={[styles.swipeHint, { backgroundColor: `${COLORS.info}10` }]}>
          <MaterialCommunityIcons name="gesture-swipe-left" size={16} color={COLORS.info} />
          <Text style={[styles.swipeHintText, { color: COLORS.info }]}>
            Swipe left on a notification to delete or mark as read
          </Text>
        </View>
      )}

      {/* Filter Chips with count badges */}
      <View style={[styles.filterRow, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {FILTER_CHIPS.map((chip) => {
            const isActive = activeFilter === chip.key;
            const count = typeCounts[chip.key] || 0;

            return (
              <TouchableOpacity
                key={chip.key}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: isActive ? theme.primary : (isDark ? theme.surface : COLORS.gray50),
                    borderColor: isActive ? theme.primary : theme.border,
                  },
                ]}
                onPress={() => setActiveFilter(chip.key)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: isActive ? COLORS.white : theme.textSecondary },
                  ]}
                >
                  {chip.label}
                </Text>
                {count > 0 && (
                  <View style={[
                    styles.chipBadge,
                    { backgroundColor: isActive ? 'rgba(255,255,255,0.3)' : `${theme.primary}20` },
                  ]}>
                    <Text style={[
                      styles.chipBadgeText,
                      { color: isActive ? COLORS.white : theme.primary },
                    ]}>{count}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {notifError && notifications.length === 0 ? (
        <ErrorFallback
          message={notifError}
          onRetry={() => fetchNotifications(0)}
        />
      ) : isLoading && notifications.length === 0 ? (
        <View style={{ padding: 16 }}>
          <SkeletonLoader variant="list-item" count={6} />
        </View>
      ) : notifications.length === 0 ? (
        <View style={styles.centerContainer}>
          {/* Improved empty state with illustration-style layout */}
          <View style={[styles.emptyIllustration, { backgroundColor: `${theme.primary}10` }]}>
            <MaterialCommunityIcons name="bell-check-outline" size={48} color={theme.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>All caught up!</Text>
          <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            You're all caught up! We'll notify you when something important happens.
          </Text>
          <TouchableOpacity
            style={[styles.emptyAction, { backgroundColor: `${theme.primary}10` }]}
            onPress={() => router.push('/(tabs)/destinations')}
          >
            <MaterialCommunityIcons name="compass-outline" size={18} color={theme.primary} />
            <Text style={[styles.emptyActionText, { color: theme.primary }]}>Explore Destinations</Text>
          </TouchableOpacity>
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
                <View style={[styles.emptyIllustration, { backgroundColor: `${theme.primary}10` }]}>
                  <MaterialCommunityIcons name="filter-off-outline" size={40} color={theme.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>No {FILTER_CHIPS.find(c => c.key === activeFilter)?.label} notifications</Text>
                <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>Try selecting a different filter.</Text>
              </View>
            ) : null
          }
        />
      )}
      {/* Notification Detail Modal */}
      <Modal
        visible={!!selectedNotification}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedNotification(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
          <View style={{
            backgroundColor: theme.card,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            padding: 20,
            paddingBottom: 40,
            maxHeight: '70%',
          }}>
            {selectedNotification && (
              <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <View style={{
                      width: 40, height: 40, borderRadius: 20,
                      backgroundColor: `${getNotificationColor(selectedNotification.type)}20`,
                      alignItems: 'center', justifyContent: 'center',
                    }}>
                      <MaterialCommunityIcons
                        name={getNotificationIcon(selectedNotification.type) as any}
                        size={22}
                        color={getNotificationColor(selectedNotification.type)}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 11, fontWeight: '600', color: getNotificationColor(selectedNotification.type), textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        {selectedNotification.type}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.textSecondary || COLORS.gray500 }}>
                        {formatTime(selectedNotification.created_at)}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={() => setSelectedNotification(null)}>
                    <MaterialCommunityIcons name="close" size={24} color={COLORS.gray500} />
                  </TouchableOpacity>
                </View>

                <Text style={{ fontSize: 18, fontWeight: '700', color: theme.text || COLORS.gray900, marginBottom: 12 }}>
                  {selectedNotification.title}
                </Text>

                <Text style={{ fontSize: 15, color: theme.textSecondary || COLORS.gray600, lineHeight: 22, marginBottom: 24 }}>
                  {selectedNotification.body || selectedNotification.message || ''}
                </Text>

                {getNavigationTarget(selectedNotification) && (
                  <TouchableOpacity
                    style={{
                      backgroundColor: COLORS.primary,
                      borderRadius: 12,
                      paddingVertical: 14,
                      alignItems: 'center',
                      marginBottom: 8,
                    }}
                    onPress={handleGoToAction}
                  >
                    <Text style={{ color: COLORS.white, fontSize: 15, fontWeight: '600' }}>
                      View Details
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={{
                    borderRadius: 12,
                    paddingVertical: 14,
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: COLORS.gray200,
                  }}
                  onPress={() => setSelectedNotification(null)}
                >
                  <Text style={{ color: theme.text || COLORS.gray700, fontSize: 15, fontWeight: '600' }}>
                    Dismiss
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  markAllButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  markAllText: {
    fontSize: 13,
    fontWeight: '600',
  },
  clearAllButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  clearAllText: {
    fontSize: 13,
    fontWeight: '600',
  },
  headerPlaceholder: {
    width: 80,
  },
  swipeHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  swipeHintText: {
    fontSize: 12,
    fontWeight: '500',
  },
  filterRow: {
    borderBottomWidth: 1,
  },
  filterScroll: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 4,
    gap: 6,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipBadge: {
    minWidth: 20,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  chipBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyIllustration: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  emptyAction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 20,
    gap: 6,
  },
  emptyActionText: {
    fontSize: 14,
    fontWeight: '600',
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
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  notificationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  unreadGradientHint: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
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
    flex: 1,
    marginRight: 8,
  },
  unreadText: {
    fontWeight: '700',
  },
  timestamp: {
    fontSize: 11,
  },
  notifBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  swipeActionsRight: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  swipeAction: {
    width: 72,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  swipeActionText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '600',
  },
});
