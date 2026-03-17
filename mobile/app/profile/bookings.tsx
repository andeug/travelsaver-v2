import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { BookingsService, Booking } from '../../services/bookings';
import { useTheme } from '../../contexts/ThemeContext';
import { useRefreshControl } from '../../hooks/useRefreshControl';
import { ErrorFallback } from '../../components/ErrorFallback';
import { SkeletonLoader } from '../../components/SkeletonLoader';
import { EmptyState } from '../../components/EmptyState';

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'pending', label: 'Pending' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  pending: { bg: `${COLORS.warning}15`, text: COLORS.warning },
  confirmed: { bg: `${COLORS.success}15`, text: COLORS.success },
  in_progress: { bg: `${COLORS.info}15`, text: COLORS.info },
  completed: { bg: `${COLORS.gray200}`, text: COLORS.gray600 },
  cancelled: { bg: `${COLORS.error}15`, text: COLORS.error },
};

const STATUS_ICONS: Record<string, string> = {
  pending: 'clock-outline',
  confirmed: 'check-circle-outline',
  in_progress: 'airplane-takeoff',
  completed: 'check-all',
  cancelled: 'close-circle-outline',
};

export default function BookingsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchBookings = useCallback(async () => {
    setError(null);
    try {
      const result = await BookingsService.list(
        0,
        50,
        activeFilter === 'all' ? undefined : activeFilter
      );
      setBookings(result.bookings || []);
    } catch (e: any) {
      console.error('Bookings fetch error:', e);
      setError(e.message || 'Failed to load bookings');
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, [activeFilter]);

  useEffect(() => {
    setLoading(true);
    fetchBookings();
  }, [fetchBookings]);

  const { refreshControlProps } = useRefreshControl(fetchBookings);

  // Filter bookings by search query (destination name or booking reference)
  const filteredBookings = useMemo(() => {
    if (!searchQuery.trim()) return bookings;
    const q = searchQuery.toLowerCase();
    return bookings.filter(
      (b) =>
        b.destination_name?.toLowerCase().includes(q) ||
        b.booking_reference?.toLowerCase().includes(q)
    );
  }, [bookings, searchQuery]);

  const handleCancelBooking = (booking: Booking) => {
    Alert.alert(
      'Cancel Booking',
      `Are you sure you want to cancel your booking to ${booking.destination_name}?`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            try {
              await BookingsService.cancel(booking.id);
              Alert.alert('Cancelled', 'Your booking has been cancelled.');
              fetchBookings();
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Failed to cancel booking');
            }
          },
        },
      ]
    );
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getStatusColor = (status: string) => {
    return STATUS_COLORS[status] || STATUS_COLORS.pending;
  };

  const formatStatus = (status: string) => {
    return status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ');
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        {/* Skeleton search bar */}
        <View style={{ paddingHorizontal: 16, paddingVertical: 12, backgroundColor: theme.card }}>
          <SkeletonLoader width="100%" height={40} borderRadius={10} />
        </View>
        {/* Skeleton filter chips */}
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: theme.card }}>
          <SkeletonLoader width={60} height={32} borderRadius={20} />
          <SkeletonLoader width={80} height={32} borderRadius={20} />
          <SkeletonLoader width={70} height={32} borderRadius={20} />
          <SkeletonLoader width={90} height={32} borderRadius={20} />
        </View>
        {/* Skeleton booking cards */}
        <View style={{ padding: 16 }}>
          <SkeletonLoader variant="card" count={3} />
        </View>
      </SafeAreaView>
    );
  }

  if (error && bookings.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['bottom']}>
        <ErrorFallback
          message={error}
          onRetry={() => {
            setLoading(true);
            fetchBookings();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['bottom']}>
      {/* Search Bar */}
      <View style={[styles.searchContainer, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <View style={[styles.searchBar, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <MaterialCommunityIcons name="magnify" size={20} color={COLORS.gray400} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search by destination or reference..."
            placeholderTextColor={COLORS.gray400}
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <MaterialCommunityIcons name="close-circle" size={18} color={COLORS.gray400} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Status Filters */}
      <View style={[styles.filterContainer, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {STATUS_FILTERS.map((filter) => (
            <TouchableOpacity
              key={filter.key}
              style={[styles.filterChip, activeFilter === filter.key && styles.filterChipActive]}
              onPress={() => setActiveFilter(filter.key)}
            >
              <Text style={[styles.filterChipText, activeFilter === filter.key && styles.filterChipTextActive]}>
                {filter.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl {...refreshControlProps} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
      >
        {error ? (
          <ErrorFallback
            message={error}
            onRetry={() => fetchBookings()}
          />
        ) : filteredBookings.length === 0 ? (
          <EmptyState
            variant={searchQuery.trim() ? 'no-results' : 'no-bookings'}
            title={
              searchQuery.trim()
                ? 'No Matches Found'
                : activeFilter !== 'all'
                  ? `No ${activeFilter} bookings`
                  : undefined
            }
            subtitle={
              searchQuery.trim()
                ? 'No bookings match your search. Try a different term.'
                : activeFilter !== 'all'
                  ? `You don't have any ${activeFilter} bookings right now.`
                  : undefined
            }
            action={{
              label: searchQuery.trim() ? 'Clear Search' : 'Plan Your Next Adventure',
              icon: searchQuery.trim() ? 'close' : 'compass-outline',
              onPress: () => {
                if (searchQuery.trim()) {
                  setSearchQuery('');
                } else {
                  router.push('/booking');
                }
              },
            }}
          />
        ) : (
          filteredBookings.map((booking) => {
            const statusColor = getStatusColor(booking.status);
            return (
              <TouchableOpacity
                key={booking.id}
                style={[styles.card, { backgroundColor: theme.card }]}
                activeOpacity={0.7}
                onPress={() => {
                  router.push({
                    pathname: '/booking/detail',
                    params: {
                      booking_id: booking.id,
                      booking_reference: booking.booking_reference || '',
                      destination_name: booking.destination_name,
                      check_in: booking.check_in,
                      check_out: booking.check_out,
                      guests: String(booking.guests),
                      total_amount: String(booking.total_amount),
                      status: booking.status,
                      payment_method: booking.payment_method || '',
                      hotel_name: booking.accommodation?.name || '',
                      room_type_name: booking.accommodation?.room_type || '',
                      created_at: booking.created_at,
                    },
                  });
                }}
              >
                {/* Card Header */}
                <View style={[styles.cardHeader, { borderBottomColor: theme.border }]}>
                  <View style={styles.destRow}>
                    <View style={styles.destIcon}>
                      <MaterialCommunityIcons name="map-marker" size={18} color={COLORS.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.destName}>{booking.destination_name}</Text>
                      {booking.accommodation && (
                        <Text style={styles.hotelName}>{booking.accommodation.name}</Text>
                      )}
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
                      <MaterialCommunityIcons
                        name={(STATUS_ICONS[booking.status] || 'clock-outline') as any}
                        size={12}
                        color={statusColor.text}
                      />
                      <Text style={[styles.statusText, { color: statusColor.text }]}>
                        {formatStatus(booking.status)}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Card Body */}
                <View style={styles.cardBody}>
                  <View style={styles.infoRow}>
                    <MaterialCommunityIcons name="calendar-range" size={16} color={COLORS.gray400} />
                    <Text style={styles.infoText}>
                      {formatDate(booking.check_in)} - {formatDate(booking.check_out)}
                    </Text>
                  </View>
                  <View style={styles.infoRow}>
                    <MaterialCommunityIcons name="account-multiple" size={16} color={COLORS.gray400} />
                    <Text style={styles.infoText}>{booking.guests} traveler{booking.guests > 1 ? 's' : ''}</Text>
                  </View>
                </View>

                {/* Card Footer */}
                <View style={[styles.cardFooter, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
                  <View>
                    <Text style={styles.priceLabel}>Total</Text>
                    <Text style={styles.priceValue}>
                      {booking.currency} {booking.total_amount.toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.cardActions}>
                    {(booking.status === 'pending' || booking.status === 'confirmed') && (
                      <TouchableOpacity
                        style={styles.cancelBtn}
                        onPress={() => handleCancelBooking(booking)}
                      >
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      </TouchableOpacity>
                    )}
                    {booking.booking_reference && (
                      <View style={styles.refBadge}>
                        <Text style={styles.refText}>{booking.booking_reference}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* FAB - New Booking */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/booking')}
      >
        <MaterialCommunityIcons name="plus" size={28} color={COLORS.white} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },

  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
    color: COLORS.gray900,
  },

  filterContainer: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  filterScroll: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.gray100,
    marginRight: 8,
  },
  filterChipActive: { backgroundColor: COLORS.primary },
  filterChipText: { fontSize: 13, fontWeight: '600', color: COLORS.gray600 },
  filterChipTextActive: { color: COLORS.white },

  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900, marginTop: 16 },
  emptyText: { fontSize: 14, color: COLORS.gray500, marginTop: 4, textAlign: 'center' },
  retryBtn: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  retryBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.white },
  newBookingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
  },
  newBookingBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.white },

  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  cardHeader: {
    padding: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  destRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  destIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  destName: { fontSize: 16, fontWeight: '700', color: COLORS.gray900 },
  hotelName: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: { fontSize: 11, fontWeight: '700' },

  cardBody: { paddingHorizontal: 16, paddingVertical: 10, gap: 6 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoText: { fontSize: 13, color: COLORS.gray600 },

  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    backgroundColor: COLORS.gray50,
  },
  priceLabel: { fontSize: 11, color: COLORS.gray400, fontWeight: '500' },
  priceValue: { fontSize: 16, fontWeight: '700', color: COLORS.primary },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: `${COLORS.error}10`,
  },
  cancelBtnText: { fontSize: 12, fontWeight: '600', color: COLORS.error },
  refBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: COLORS.gray100,
  },
  refText: { fontSize: 10, fontWeight: '600', color: COLORS.gray500, letterSpacing: 0.5 },

  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.large,
  },
});
