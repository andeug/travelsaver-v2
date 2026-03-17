import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  FlatList,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { ApiClient } from '../../services/api';
import { useWalletStore } from '../../stores/walletStore';
import { useNotificationsStore } from '../../stores/notificationsStore';
import { useBookingsStore } from '../../stores/bookingsStore';
import { SkeletonLoader } from '../../components/SkeletonLoader';
import { EmptyState } from '../../components/EmptyState';
import { useRefreshControl } from '../../hooks/useRefreshControl';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { ErrorFallback } from '../../components/ErrorFallback';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useDestinationsStore } from '../../stores/destinationsStore';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = SCREEN_WIDTH * 0.7;

function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getFirstName(fullName: string | undefined): string {
  if (!fullName) return 'Traveler';
  return fullName.split(' ')[0];
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { theme, isDark } = useTheme();
  const walletBalance = useWalletStore((s) => s.balance);
  const walletCurrency = useWalletStore((s) => s.currency);
  const walletTransactions = useWalletStore((s) => s.transactions);
  const refreshWallet = useWalletStore((s) => s.refreshWallet);
  const unreadCount = useNotificationsStore((s) => s.unreadCount);
  const getUnreadCount = useNotificationsStore((s) => s.getUnreadCount);
  const bookings = useBookingsStore((s) => s.bookings);
  const fetchBookings = useBookingsStore((s) => s.fetchBookings);

  const [totalSavings, setTotalSavings] = useState(0);
  const [savingsGoal, setSavingsGoal] = useState(0);
  const [destinations, setDestinations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});
  const [criticalError, setCriticalError] = useState(false);
  const { isOnline } = useNetworkStatus();
  const cachedDestinations = useDestinationsStore((s) => s.destinations);

  const fetchData = useCallback(async () => {
    const errors: Record<string, string> = {};
    let anySuccess = false;

    // Fetch each section independently so partial failures don't crash the screen
    try {
      await refreshWallet();
      anySuccess = true;
    } catch (e) {
      errors.wallet = 'Failed to load wallet';
      console.error('Home wallet error:', e);
    }

    try {
      const destRes = await ApiClient.get<any>('/destinations?limit=6&featured_only=true');
      if (destRes.success && destRes.data) {
        const items = destRes.data.destinations || destRes.data.items || destRes.data || [];
        setDestinations(Array.isArray(items) ? items.slice(0, 6) : []);
      }
      anySuccess = true;
    } catch (e) {
      errors.destinations = 'Failed to load destinations';
      // Fall back to cached destinations
      if (cachedDestinations.length > 0) {
        setDestinations(cachedDestinations.slice(0, 6));
      }
      console.error('Home destinations error:', e);
    }

    try {
      await getUnreadCount();
    } catch (e) {
      console.error('Home notifications error:', e);
    }

    try {
      const savingsRes = await ApiClient.get<any>('/savings');
      if (savingsRes.success && savingsRes.data) {
        const goals = savingsRes.data.goals || savingsRes.data.items || savingsRes.data || [];
        if (Array.isArray(goals)) {
          const total = goals.reduce((sum: number, g: any) => sum + (g.current_amount || 0), 0);
          const goalTotal = goals.reduce((sum: number, g: any) => sum + (g.target_amount || 0), 0);
          setTotalSavings(total);
          setSavingsGoal(goalTotal);
        }
      }
      anySuccess = true;
    } catch (e) {
      errors.savings = 'Failed to load savings';
      console.error('Home savings error:', e);
    }

    try {
      await fetchBookings();
    } catch (e) {
      errors.bookings = 'Failed to load bookings';
      console.error('Home bookings error:', e);
    }

    setSectionErrors(errors);
    setCriticalError(!anySuccess && Object.keys(errors).length > 0);
    setLoading(false);
  }, [refreshWallet, getUnreadCount, fetchBookings, cachedDestinations]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const { refreshControlProps } = useRefreshControl(fetchData);

  const transactions = walletTransactions.slice(0, 5);

  const activeBookings = bookings.filter(
    (b) => b.status === 'confirmed' || b.status === 'pending' || b.status === 'in_progress'
  );
  const upcomingBookings = activeBookings.slice(0, 3);

  const savingsProgress = savingsGoal > 0 ? Math.min(totalSavings / savingsGoal, 1) : 0;

  const getTxIcon = (tx: any): keyof typeof MaterialCommunityIcons.glyphMap => {
    const t = (tx.transaction_type || tx.type || '').toLowerCase();
    if (t.includes('deposit') || t.includes('top')) return 'bank-transfer-in';
    if (t.includes('transfer')) return 'send';
    if (t.includes('payment') || t.includes('pay')) return 'credit-card';
    if (t.includes('withdraw')) return 'cash-minus';
    return 'swap-horizontal';
  };

  const isTxIncome = (tx: any): boolean => {
    const t = (tx.transaction_type || tx.type || '').toLowerCase();
    return t.includes('deposit') || t.includes('top') || t.includes('receive') || t.includes('refund') || t.includes('transfer_in');
  };

  const quickActions: Array<{
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    label: string;
    onPress: () => void;
  }> = [
    { icon: 'airplane-takeoff', label: 'Book Trip', onPress: () => router.push('/(tabs)/destinations') },
    { icon: 'plus-circle', label: 'Top Up', onPress: () => router.push('/wallet/topup') },
    { icon: 'piggy-bank', label: 'Save', onPress: () => router.push('/(tabs)/savings') },
    { icon: 'robot', label: 'AI Planner', onPress: () => router.push('/ai-planner') },
    { icon: 'compass-outline', label: 'Guides', onPress: () => router.push('/guides') },
    { icon: 'account-group', label: 'Community', onPress: () => router.push('/community') },
  ];

  const moreServices: Array<{
    icon: string;
    label: string;
    onPress: () => void;
    color: string;
  }> = [
    { icon: 'shield-check', label: 'Insurance', onPress: () => router.push('/insurance'), color: '#3B82F6' },
    { icon: 'currency-usd', label: 'Currency', onPress: () => router.push('/currency'), color: '#10B981' },
    { icon: 'weather-sunny', label: 'Weather', onPress: () => router.push('/weather'), color: '#F59E0B' },
    { icon: 'account-multiple-plus', label: 'Referrals', onPress: () => router.push('/referral'), color: '#8B5CF6' },
    { icon: 'compare-horizontal', label: 'Compare', onPress: () => router.push('/compare'), color: '#EC4899' },
    { icon: 'clipboard-check', label: 'Checklist', onPress: () => router.push('/checklist'), color: '#14B8A6' },
    { icon: 'calendar-clock', label: 'Itinerary', onPress: () => router.push('/itinerary'), color: '#F97316' },
    { icon: 'account-heart', label: 'Travel Buddies', onPress: () => router.push('/buddies'), color: '#06B6D4' },
    { icon: 'tag-multiple', label: 'Deals', onPress: () => router.push('/(tabs)/destinations'), color: '#EF4444' },
  ];

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.surface }]}>
          <View>
            <SkeletonLoader width={200} height={20} borderRadius={6} />
            <SkeletonLoader width={160} height={14} borderRadius={4} style={{ marginTop: 8 }} />
          </View>
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={{ marginHorizontal: 16, marginTop: 16 }}>
            <SkeletonLoader width="100%" height={100} borderRadius={16} />
          </View>
          <View style={{ marginTop: 20, paddingHorizontal: 16 }}>
            <SkeletonLoader variant="list-item" count={3} />
          </View>
          <View style={{ marginTop: 16 }}>
            <SkeletonLoader variant="card" count={2} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (criticalError) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <ErrorFallback
          message="Unable to load data. Please check your connection and try again."
          onRetry={() => {
            setLoading(true);
            fetchData();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl {...refreshControlProps} />}
      >
        {/* Offline Banner */}
        {!isOnline && (
          <View style={styles.offlineBanner}>
            <MaterialCommunityIcons name="wifi-off" size={16} color="#92400E" />
            <Text style={styles.offlineBannerText}>You're offline — showing cached data</Text>
          </View>
        )}

        {/* Section Error Banner */}
        {Object.keys(sectionErrors).length > 0 && isOnline && (
          <View style={styles.sectionErrorBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#92400E" />
            <Text style={styles.sectionErrorText}>Some sections failed to load. Pull to refresh.</Text>
          </View>
        )}
        {/* Header with greeting */}
        <View style={[styles.header, { backgroundColor: theme.surface }]}>
          <View>
            <Text style={[styles.greeting, { color: theme.text }]}>
              {getTimeOfDayGreeting()}, {getFirstName(user?.name)}!
            </Text>
            <Text style={[styles.subheading, { color: theme.textSecondary }]}>Ready for your next adventure?</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={() => router.push('/notifications')} style={styles.iconButton}>
              <MaterialCommunityIcons name="bell-outline" size={28} color={theme.primary} />
              {unreadCount > 0 && (
                <View style={[styles.notifBadge, { borderColor: theme.surface }]}>
                  <Text style={styles.notifBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/chat')} style={styles.iconButton}>
              <MaterialCommunityIcons name="chat" size={28} color={theme.primary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Stats Row */}
        <View style={[styles.statsRow, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: isDark ? theme.background : COLORS.gray50 }]}
            onPress={() => router.push('/(tabs)/wallet')}
            accessibilityLabel={`Wallet balance: ${walletCurrency} ${walletBalance.toLocaleString()}`}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="wallet" size={22} color={theme.primary} />
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Balance</Text>
            <AnimatedNumber
              value={walletBalance}
              type="currency"
              prefix={walletCurrency}
              style={{ ...styles.statValue, color: theme.text }}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: isDark ? theme.background : COLORS.gray50 }]}
            onPress={() => router.push('/(tabs)/savings')}
            accessibilityLabel={`Savings: ${savingsProgress > 0 ? `${Math.round(savingsProgress * 100)} percent` : `${walletCurrency} ${totalSavings.toLocaleString()}`}`}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="piggy-bank" size={22} color={COLORS.success} />
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Savings</Text>
            {savingsProgress > 0 ? (
              <AnimatedNumber
                value={Math.round(savingsProgress * 100)}
                type="percent"
                style={{ ...styles.statValue, color: theme.text }}
              />
            ) : (
              <AnimatedNumber
                value={totalSavings}
                type="currency"
                prefix={walletCurrency}
                style={{ ...styles.statValue, color: theme.text }}
              />
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: isDark ? theme.background : COLORS.gray50 }]}
            onPress={() => router.push('/(tabs)/destinations')}
            accessibilityLabel={`Active bookings: ${activeBookings.length}`}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="airplane" size={22} color={COLORS.info} />
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Bookings</Text>
            <AnimatedNumber
              value={activeBookings.length}
              type="count"
              style={{ ...styles.statValue, color: theme.text }}
            />
          </TouchableOpacity>
        </View>

        {/* Featured Destinations Carousel */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Featured Destinations</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/destinations')}>
              <Text style={[styles.seeAllLink, { color: theme.primary }]}>See all</Text>
            </TouchableOpacity>
          </View>
          {destinations.length === 0 ? (
            <View style={{ paddingHorizontal: 16 }}>
              <EmptyState
                icon="map-marker-off"
                title="No destinations"
                description="Check back later for featured destinations."
              />
            </View>
          ) : (
            <FlatList
              data={destinations}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item: any) => item.id}
              contentContainerStyle={styles.carouselContent}
              renderItem={({ item }: { item: any }) => (
                <TouchableOpacity
                  style={[styles.destinationCard, { backgroundColor: theme.card }]}
                  onPress={() => router.push(`/destination/${item.id}`)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.destinationImagePlaceholder, { backgroundColor: isDark ? theme.background : COLORS.gray100 }]}>
                    <MaterialCommunityIcons name="image-area" size={40} color={theme.textSecondary} />
                    {item.image_url && (
                      <Text style={[styles.imageOverlayText, { color: theme.textSecondary, backgroundColor: `${theme.surface}CC` }]} numberOfLines={1}>{item.country}</Text>
                    )}
                  </View>
                  <View style={styles.destinationCardBody}>
                    <Text style={[styles.destinationCardName, { color: theme.text }]} numberOfLines={1}>{item.name}</Text>
                    <View style={styles.destinationCardMeta}>
                      <Text style={[styles.destinationCardPrice, { color: theme.primary }]}>
                        From {item.currency || 'KES'} {(item.price_from || item.average_cost || 0).toLocaleString()}
                      </Text>
                      {(item.rating != null && item.rating > 0) && (
                        <View style={styles.ratingBadge}>
                          <MaterialCommunityIcons name="star" size={12} color={COLORS.accentDark} />
                          <Text style={[styles.ratingText, { color: theme.textSecondary }]}>{Number(item.rating).toFixed(1)}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              )}
            />
          )}
        </View>

        {/* Active Bookings */}
        <View style={[styles.sectionWhite, { backgroundColor: theme.surface }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Upcoming Trips</Text>
            {activeBookings.length > 0 && (
              <TouchableOpacity onPress={() => router.push('/profile/bookings')}>
                <Text style={[styles.seeAllLink, { color: theme.primary }]}>See all</Text>
              </TouchableOpacity>
            )}
          </View>
          {upcomingBookings.length === 0 ? (
            <EmptyState
              variant="no-bookings"
              action={{
                label: 'Explore Destinations',
                onPress: () => router.push('/(tabs)/destinations'),
              }}
            />
          ) : (
            upcomingBookings.map((booking) => (
              <TouchableOpacity
                key={booking.id}
                style={[styles.bookingRow, { borderBottomColor: theme.border }]}
                onPress={() => router.push(`/destination/${booking.destination_id}`)}
                activeOpacity={0.7}
              >
                <View style={styles.bookingIcon}>
                  <MaterialCommunityIcons name="airplane-takeoff" size={22} color={theme.primary} />
                </View>
                <View style={styles.bookingInfo}>
                  <Text style={[styles.bookingDest, { color: theme.text }]} numberOfLines={1}>{booking.destination_name}</Text>
                  <Text style={[styles.bookingDates, { color: theme.textSecondary }]}>
                    {new Date(booking.check_in).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    {' - '}
                    {new Date(booking.check_out).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </Text>
                </View>
                <View style={[
                  styles.statusBadge,
                  {
                    backgroundColor:
                      booking.status === 'confirmed' ? `${COLORS.success}15` :
                      booking.status === 'in_progress' ? `${COLORS.info}15` :
                      `${COLORS.accent}15`,
                  },
                ]}>
                  <Text style={[
                    styles.statusText,
                    {
                      color:
                        booking.status === 'confirmed' ? COLORS.success :
                        booking.status === 'in_progress' ? COLORS.info :
                        COLORS.accent,
                    },
                  ]}>
                    {booking.status === 'in_progress' ? 'In Progress' : booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Quick Actions 2x3 Grid */}
        <View style={[styles.sectionWhite, { backgroundColor: theme.surface }]}>
          <Text style={[styles.sectionTitle, { paddingHorizontal: 16, marginBottom: 12, color: theme.text }]}>Quick Actions</Text>
          <View style={styles.quickActionsGrid}>
            {quickActions.map((action, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.quickActionButton}
                onPress={action.onPress}
                activeOpacity={0.7}
                accessibilityLabel={action.label}
                accessibilityRole="button"
              >
                <View style={[styles.quickActionIcon, { backgroundColor: `${theme.primary}10` }]}>
                  <MaterialCommunityIcons name={action.icon} size={28} color={theme.primary} />
                </View>
                <Text style={[styles.quickActionLabel, { color: theme.textSecondary }]}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* More Services */}
        <View style={[styles.sectionWhite, { backgroundColor: theme.surface }]}>
          <Text style={[styles.sectionTitle, { paddingHorizontal: 16, marginBottom: 12, color: theme.text }]}>More Services</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12 }}>
            {moreServices.map((service, idx) => (
              <TouchableOpacity
                key={idx}
                style={{ alignItems: 'center', marginHorizontal: 8, width: 72 }}
                onPress={service.onPress}
                activeOpacity={0.7}
              >
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: `${service.color}15`, justifyContent: 'center', alignItems: 'center', marginBottom: 6 }}>
                  <MaterialCommunityIcons name={service.icon as any} size={24} color={service.color} />
                </View>
                <Text style={{ fontSize: 11, color: theme.textSecondary, textAlign: 'center' }} numberOfLines={1}>{service.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Recent Transactions */}
        <View style={[styles.sectionWhite, { backgroundColor: theme.surface }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Activity</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/wallet')}>
              <Text style={[styles.seeAllLink, { color: theme.primary }]}>See all</Text>
            </TouchableOpacity>
          </View>
          {transactions.length === 0 ? (
            <View style={{ paddingVertical: 16 }}>
              <EmptyState
                icon="swap-horizontal"
                title="No recent transactions"
                description="Your recent wallet activity will appear here."
              />
            </View>
          ) : (
            transactions.map((tx: any) => (
              <View key={tx.id} style={[styles.transactionRow, { borderBottomColor: theme.border }]}>
                <MaterialCommunityIcons
                  name={getTxIcon(tx)}
                  size={24}
                  color={isTxIncome(tx) ? COLORS.success : COLORS.error}
                />
                <View style={styles.txContent}>
                  <Text style={[styles.txDescription, { color: theme.text }]}>{tx.description || tx.transaction_type || 'Transaction'}</Text>
                  <Text style={[styles.txCategory, { color: theme.textSecondary }]}>{tx.reference || tx.status || ''}</Text>
                </View>
                <Text style={[styles.txAmount, { color: isTxIncome(tx) ? COLORS.success : COLORS.error }]}>
                  {isTxIncome(tx) ? '+' : '-'}{walletCurrency} {Math.abs(tx.amount || 0).toLocaleString()}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Promotional Banner */}
        <TouchableOpacity
          style={styles.promoBanner}
          onPress={() => router.push('/(tabs)/savings')}
          activeOpacity={0.85}
        >
          <View style={styles.promoContent}>
            <View style={styles.promoIconBg}>
              <MaterialCommunityIcons name="percent-outline" size={28} color="#FFFFFF" />
            </View>
            <View style={styles.promoText}>
              <Text style={styles.promoTitle}>Earn 5% interest on savings!</Text>
              <Text style={styles.promoSubtitle}>Start a savings plan today and watch your money grow.</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={24} color="#FFFFFF80" />
          </View>
        </TouchableOpacity>

        <View style={{ height: 30 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  // Header
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: { fontSize: 20, fontWeight: '700', marginBottom: 4 },
  subheading: { fontSize: 13 },
  headerActions: { flexDirection: 'row', gap: 16 },
  iconButton: { position: 'relative' },
  notifBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: COLORS.error,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
  },
  notifBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },

  // Quick Stats Row
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    borderBottomWidth: 1,
  },
  statCard: {
    flex: 1,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  statLabel: { fontSize: 11, fontWeight: '600' },
  statValue: { fontSize: 14, fontWeight: '700' },

  // Sections
  section: { marginTop: 16 },
  sectionWhite: { marginTop: 12, paddingVertical: 16 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  seeAllLink: { fontSize: 13, fontWeight: '600' },

  // Destinations Carousel
  carouselContent: { paddingHorizontal: 16, gap: 12 },
  destinationCard: {
    width: CARD_WIDTH,
    borderRadius: 14,
    overflow: 'hidden',
    ...SHADOWS.medium,
  },
  destinationImagePlaceholder: {
    width: '100%',
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageOverlayText: {
    position: 'absolute',
    bottom: 8,
    left: 10,
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  destinationCardBody: { padding: 12 },
  destinationCardName: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  destinationCardMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  destinationCardPrice: { fontSize: 13, fontWeight: '600' },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { fontSize: 12, fontWeight: '600' },

  // Bookings
  bookingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  bookingIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  bookingInfo: { flex: 1 },
  bookingDest: { fontSize: 15, fontWeight: '600' },
  bookingDates: { fontSize: 12, marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  statusText: { fontSize: 11, fontWeight: '700' },

  // Quick Actions Grid (2x3)
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 0,
  },
  quickActionButton: {
    width: '33.33%',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 8,
  },
  quickActionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionLabel: { fontSize: 12, fontWeight: '600' },

  // Transactions
  transactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  txContent: { flex: 1, marginLeft: 12 },
  txDescription: { fontSize: 14, fontWeight: '600' },
  txCategory: { fontSize: 12, marginTop: 2 },
  txAmount: { fontSize: 14, fontWeight: '700' },

  // Promo Banner
  promoBanner: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    overflow: 'hidden',
    ...SHADOWS.large,
  },
  promoContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  promoIconBg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  promoText: { flex: 1 },
  promoTitle: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', marginBottom: 4 },
  promoSubtitle: { fontSize: 12, color: '#FFFFFFB0', lineHeight: 17 },

  // Offline & Error Banners
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
  },
  offlineBannerText: { fontSize: 13, fontWeight: '600', color: '#92400E', flex: 1 },
  sectionErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
  },
  sectionErrorText: { fontSize: 13, fontWeight: '600', color: '#92400E', flex: 1 },
});
