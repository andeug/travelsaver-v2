import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  FlatList,
  Dimensions,
  Platform,
  Image,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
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

function getDestinationImageUrl(dest: any): string | null {
  // Try images array (backend returns DestinationImage objects with .url)
  if (dest.images && Array.isArray(dest.images) && dest.images.length > 0) {
    const primary = dest.images.find((img: any) => img.is_primary);
    return (primary || dest.images[0]).url || null;
  }
  // Try gallery array (string URLs)
  if (dest.gallery && Array.isArray(dest.gallery) && dest.gallery.length > 0) {
    return dest.gallery[0];
  }
  // Try direct image_url field
  if (dest.image_url) return dest.image_url;
  return null;
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { theme, isDark } = useTheme();

  // Page entry animations — start at 1 so content is visible even if animation never fires
  const headerAnim = useRef(new Animated.Value(1)).current;
  const contentAnim = useRef(new Animated.Value(1)).current;
  const contentTranslate = useRef(new Animated.Value(0)).current;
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
  const [sectionRetrying, setSectionRetrying] = useState<Record<string, boolean>>({});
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

  const retrySection = useCallback(async (section: string) => {
    setSectionRetrying((prev) => ({ ...prev, [section]: true }));
    try {
      if (section === 'wallet') {
        await refreshWallet();
      } else if (section === 'destinations') {
        const destRes = await ApiClient.get<any>('/destinations?limit=6&featured_only=true');
        if (destRes.success && destRes.data) {
          const items = destRes.data.destinations || destRes.data.items || destRes.data || [];
          setDestinations(Array.isArray(items) ? items.slice(0, 6) : []);
        }
      } else if (section === 'savings') {
        const savingsRes = await ApiClient.get<any>('/savings');
        if (savingsRes.success && savingsRes.data) {
          const goals = savingsRes.data.goals || savingsRes.data.items || savingsRes.data || [];
          if (Array.isArray(goals)) {
            setTotalSavings(goals.reduce((sum: number, g: any) => sum + (g.current_amount || 0), 0));
            setSavingsGoal(goals.reduce((sum: number, g: any) => sum + (g.target_amount || 0), 0));
          }
        }
      } else if (section === 'bookings') {
        await fetchBookings();
      }
      setSectionErrors((prev) => {
        const next = { ...prev };
        delete next[section];
        return next;
      });
    } catch (e) {
      console.error(`Retry ${section} error:`, e);
    } finally {
      setSectionRetrying((prev) => ({ ...prev, [section]: false }));
    }
  }, [refreshWallet, fetchBookings]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Run entry animation once data loads
  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(headerAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
        Animated.timing(contentAnim, { toValue: 1, duration: 450, delay: 100, useNativeDriver: true }),
        Animated.timing(contentTranslate, { toValue: 0, duration: 450, delay: 100, useNativeDriver: true }),
      ]).start();
    }
  }, [loading]);

  const { refreshControlProps } = useRefreshControl(fetchData);

  const transactions = walletTransactions.slice(0, 5);

  const activeBookings = bookings.filter(
    (b) => b.status === 'confirmed' || b.status === 'pending' || b.status === 'in_progress'
  );
  const upcomingBookings = activeBookings.slice(0, 3);

  /** Calculate days until check-in */
  const getDaysUntil = (dateStr: string): number => {
    const now = new Date();
    const target = new Date(dateStr);
    const diffMs = target.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  };

  /** Human-friendly countdown label */
  const getCountdownLabel = (dateStr: string): string => {
    const days = getDaysUntil(dateStr);
    if (days === 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    if (days <= 7) return `${days}d away`;
    if (days <= 30) return `${Math.ceil(days / 7)}w away`;
    return `${Math.ceil(days / 30)}mo away`;
  };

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
    gradient: readonly [string, string];
  }> = [
    { icon: 'airplane-takeoff', label: 'Book Trip', onPress: () => router.push('/(tabs)/destinations'), gradient: ['#0F766E', '#14B8A6'] as const },
    { icon: 'plus-circle', label: 'Top Up', onPress: () => router.push('/wallet/topup'), gradient: ['#3B82F6', '#60A5FA'] as const },
    { icon: 'piggy-bank', label: 'Save', onPress: () => router.push('/(tabs)/savings'), gradient: ['#10B981', '#34D399'] as const },
    { icon: 'robot', label: 'AI Planner', onPress: () => router.push('/ai-planner'), gradient: ['#8B5CF6', '#A78BFA'] as const },
    { icon: 'compass-outline', label: 'Guides', onPress: () => router.push('/guides'), gradient: ['#F59E0B', '#FBBF24'] as const },
    { icon: 'account-group', label: 'Community', onPress: () => router.push('/community'), gradient: ['#EC4899', '#F472B6'] as const },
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
        <LinearGradient
          colors={[COLORS.primary, COLORS.primaryLight]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.gradientHeader, { paddingBottom: 24 }]}
        >
          <View style={styles.headerTop}>
            <View style={styles.headerLeft}>
              <View style={styles.avatarCircle}>
                <SkeletonLoader width={40} height={40} borderRadius={20} />
              </View>
              <View>
                <SkeletonLoader width={120} height={14} borderRadius={4} />
                <SkeletonLoader width={80} height={18} borderRadius={4} style={{ marginTop: 6 }} />
              </View>
            </View>
          </View>
        </LinearGradient>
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
        {Object.keys(sectionErrors).length > 0 && (
          <View style={styles.sectionErrorBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#92400E" />
            <Text style={styles.sectionErrorText}>
              Failed to load: {Object.keys(sectionErrors).join(', ')}. Pull to refresh.
            </Text>
          </View>
        )}
        {/* Gradient Header — fades in */}
        <Animated.View style={{ opacity: headerAnim }}>
        <LinearGradient
          colors={[COLORS.primary, COLORS.primaryLight]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradientHeader}
        >
          <View style={styles.headerTop}>
            <TouchableOpacity style={styles.headerLeft} onPress={() => router.push('/profile')} activeOpacity={0.7}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>
                  {(user?.name || 'T').charAt(0).toUpperCase()}
                </Text>
              </View>
              <View>
                <Text style={styles.greetingWhite}>
                  {getTimeOfDayGreeting()}
                </Text>
                <Text style={styles.nameWhite}>
                  {getFirstName(user?.name)}
                </Text>
              </View>
            </TouchableOpacity>
            <View style={styles.headerActions}>
              <TouchableOpacity onPress={() => router.push('/notifications')} style={styles.iconButton}>
                <View style={styles.headerIconBg}>
                  <MaterialCommunityIcons name="bell-outline" size={22} color="#FFFFFF" />
                </View>
                {unreadCount > 0 && (
                  <View style={styles.notifBadge}>
                    <Text style={styles.notifBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push('/chat')} style={styles.iconButton}>
                <View style={styles.headerIconBg}>
                  <MaterialCommunityIcons name="chat-outline" size={22} color="#FFFFFF" />
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Search Bar */}
          <TouchableOpacity
            style={styles.searchBar}
            onPress={() => router.push('/(tabs)/destinations')}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="magnify" size={20} color={COLORS.gray400} />
            <Text style={styles.searchPlaceholder}>Search destinations, guides, deals...</Text>
          </TouchableOpacity>
        </LinearGradient>
        </Animated.View>

        {/* Remaining content fades + slides up */}
        <Animated.View style={{ opacity: contentAnim, transform: [{ translateY: contentTranslate }] }}>

        {/* Quick Stats Row */}
        <View style={[styles.statsRow, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          {sectionErrors.wallet ? (
            <TouchableOpacity
              style={[styles.statCard, { backgroundColor: isDark ? theme.background : COLORS.gray50 }]}
              onPress={() => retrySection('wallet')}
              accessibilityLabel="Retry loading wallet"
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="wallet" size={22} color={COLORS.error} />
              <Text style={[styles.statLabel, { color: COLORS.error }]}>
                {sectionRetrying.wallet ? 'Loading...' : 'Tap to retry'}
              </Text>
            </TouchableOpacity>
          ) : (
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
          )}
          {sectionErrors.savings ? (
            <TouchableOpacity
              style={[styles.statCard, { backgroundColor: isDark ? theme.background : COLORS.gray50 }]}
              onPress={() => retrySection('savings')}
              accessibilityLabel="Retry loading savings"
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="piggy-bank" size={22} color={COLORS.error} />
              <Text style={[styles.statLabel, { color: COLORS.error }]}>
                {sectionRetrying.savings ? 'Loading...' : 'Tap to retry'}
              </Text>
            </TouchableOpacity>
          ) : (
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
          )}
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: isDark ? theme.background : COLORS.gray50 }]}
            onPress={() => router.push('/profile/bookings')}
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
          {sectionErrors.destinations ? (
            <View style={{ paddingHorizontal: 16 }}>
              <ErrorFallback
                compact
                message={sectionErrors.destinations}
                onRetry={() => retrySection('destinations')}
              />
            </View>
          ) : destinations.length === 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carouselContent}>
              {[1, 2, 3].map((i) => (
                <View key={i} style={[styles.destinationCard, { overflow: 'hidden' }]}>
                  <SkeletonLoader width={CARD_WIDTH} height={140} borderRadius={0} />
                  <View style={{ padding: 12 }}>
                    <SkeletonLoader width={CARD_WIDTH * 0.6} height={16} borderRadius={4} />
                    <SkeletonLoader width={CARD_WIDTH * 0.4} height={14} borderRadius={4} style={{ marginTop: 8 }} />
                  </View>
                </View>
              ))}
            </ScrollView>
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
                    {getDestinationImageUrl(item) ? (
                      <Image
                        source={{ uri: getDestinationImageUrl(item)! }}
                        style={styles.destinationImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <MaterialCommunityIcons name="image-area" size={40} color={theme.textSecondary} />
                    )}
                    <LinearGradient
                      colors={['transparent', 'rgba(0,0,0,0.55)']}
                      style={styles.imageGradientOverlay}
                    >
                      {item.country && (
                        <Text style={styles.imageCountryText} numberOfLines={1}>{item.country}</Text>
                      )}
                    </LinearGradient>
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

        {/* Share Trip Promo Card */}
        <TouchableOpacity
          style={styles.shareTripCard}
          onPress={() => router.push('/buddies')}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={['#8B5CF6', '#6D28D9']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.shareTripGradient}
          >
            <View style={styles.shareTripContent}>
              <View style={styles.shareTripLeft}>
                <Text style={styles.shareTripTitle}>Travel with friends!</Text>
                <Text style={styles.shareTripSubtitle}>
                  Share your trip plans and split costs with travel buddies.
                </Text>
                <View style={styles.shareTripButton}>
                  <Text style={styles.shareTripButtonText}>Find Buddies</Text>
                  <MaterialCommunityIcons name="arrow-right" size={16} color="#8B5CF6" />
                </View>
              </View>
              <View style={styles.shareTripIconContainer}>
                <MaterialCommunityIcons name="account-multiple-plus" size={48} color="#FFFFFF30" />
              </View>
            </View>
          </LinearGradient>
        </TouchableOpacity>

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
          {sectionErrors.bookings ? (
            <ErrorFallback
              compact
              message={sectionErrors.bookings}
              onRetry={() => retrySection('bookings')}
            />
          ) : upcomingBookings.length === 0 ? (
            <EmptyState
              variant="no-bookings"
              action={{
                label: 'Explore Destinations',
                onPress: () => router.push('/(tabs)/destinations'),
              }}
            />
          ) : (
            upcomingBookings.map((booking) => {
              const daysUntil = getDaysUntil(booking.check_in);
              const countdownLabel = getCountdownLabel(booking.check_in);
              const isUrgent = daysUntil <= 3;
              const bookingTypeIcon: keyof typeof MaterialCommunityIcons.glyphMap =
                booking.booking_type === 'flight' ? 'airplane' :
                booking.booking_type === 'hotel' ? 'bed' :
                booking.booking_type === 'package' ? 'package-variant' :
                'airplane-takeoff';

              return (
                <TouchableOpacity
                  key={booking.id}
                  style={[styles.bookingRow, { borderBottomColor: theme.border }]}
                  onPress={() => router.push('/profile/bookings')}
                  activeOpacity={0.7}
                >
                  <View style={[styles.bookingIcon, isUrgent && { backgroundColor: `${COLORS.accent}15` }]}>
                    <MaterialCommunityIcons name={bookingTypeIcon} size={22} color={isUrgent ? COLORS.accent : theme.primary} />
                  </View>
                  <View style={styles.bookingInfo}>
                    <Text style={[styles.bookingDest, { color: theme.text }]} numberOfLines={1}>{booking.destination_name}</Text>
                    <Text style={[styles.bookingDates, { color: theme.textSecondary }]}>
                      {new Date(booking.check_in).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      {' - '}
                      {new Date(booking.check_out).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </Text>
                  </View>
                  <View style={styles.bookingRight}>
                    <View style={[
                      styles.countdownBadge,
                      { backgroundColor: isUrgent ? `${COLORS.accent}15` : `${theme.primary}10` },
                    ]}>
                      <Text style={[
                        styles.countdownText,
                        { color: isUrgent ? COLORS.accent : theme.primary },
                      ]}>
                        {countdownLabel}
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
                        {booking.status === 'in_progress' ? 'In Progress' : (booking.status ?? 'unknown').charAt(0).toUpperCase() + (booking.status ?? 'unknown').slice(1)}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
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
                <LinearGradient
                  colors={action.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.quickActionIcon}
                >
                  <MaterialCommunityIcons name={action.icon} size={26} color="#FFFFFF" />
                </LinearGradient>
                <Text style={[styles.quickActionLabel, { color: theme.text }]}>{action.label}</Text>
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
          {sectionErrors.wallet ? (
            <ErrorFallback
              compact
              message="Failed to load recent activity"
              onRetry={() => retrySection('wallet')}
            />
          ) : transactions.length === 0 ? (
            <View style={{ paddingVertical: 16 }}>
              <EmptyState
                icon="swap-horizontal"
                title="No recent transactions"
                description="Your recent wallet activity will appear here."
              />
            </View>
          ) : (
            transactions.map((tx: any) => (
              <TouchableOpacity key={tx.id} style={[styles.transactionRow, { borderBottomColor: theme.border }]} onPress={() => router.push('/wallet/history')} activeOpacity={0.7}>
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
              </TouchableOpacity>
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
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  // Gradient Header
  gradientHeader: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 8 : 16,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  greetingWhite: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '500',
  },
  nameWhite: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 1,
  },
  headerActions: { flexDirection: 'row', gap: 12 },
  iconButton: { position: 'relative' },
  headerIconBg: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifBadge: {
    position: 'absolute',
    top: -2,
    right: -4,
    backgroundColor: COLORS.error,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  notifBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },

  // Search Bar
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    ...SHADOWS.small,
  },
  searchPlaceholder: {
    fontSize: 14,
    color: COLORS.gray400,
    flex: 1,
  },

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
  section: { marginTop: 20 },
  sectionWhite: { marginTop: 16, paddingVertical: 18, borderRadius: 0 },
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
    borderRadius: 18,
    overflow: 'hidden',
    ...SHADOWS.medium,
  },
  destinationImagePlaceholder: {
    width: '100%',
    height: 140,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  destinationImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
    top: 0,
    left: 0,
  },
  imageGradientOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  imageCountryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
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
  bookingRight: { alignItems: 'flex-end', gap: 4 },
  countdownBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  countdownText: { fontSize: 11, fontWeight: '700' },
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
    width: 54,
    height: 54,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.small,
  },
  quickActionLabel: { fontSize: 12, fontWeight: '600', marginTop: 2 },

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

  // Share Trip Card
  shareTripCard: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 18,
    overflow: 'hidden',
    ...SHADOWS.medium,
  },
  shareTripGradient: {
    padding: 20,
  },
  shareTripContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  shareTripLeft: {
    flex: 1,
  },
  shareTripTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  shareTripSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
    lineHeight: 18,
    marginBottom: 14,
  },
  shareTripButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  shareTripButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#8B5CF6',
  },
  shareTripIconContainer: {
    marginLeft: 12,
  },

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
