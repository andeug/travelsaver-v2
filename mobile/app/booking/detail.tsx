import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { BookingsService, Booking } from '../../services/bookings';
import { useTheme } from '../../contexts/ThemeContext';

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  pending: { bg: `${COLORS.warning}15`, text: COLORS.warning },
  confirmed: { bg: `${COLORS.success}15`, text: COLORS.success },
  in_progress: { bg: `${COLORS.info}15`, text: COLORS.info },
  completed: { bg: `${COLORS.gray200}`, text: COLORS.gray600 },
  cancelled: { bg: `${COLORS.error}15`, text: COLORS.error },
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  mpesa: 'M-Pesa',
  card: 'Credit/Debit Card',
  wallet: 'TravelSaver Wallet',
  paypal: 'PayPal',
};

// Mini timeline event interface
interface MiniTimelineEvent {
  key: string;
  icon: string;
  title: string;
  status: 'completed' | 'current' | 'upcoming';
}

function getMiniTimeline(status: string): MiniTimelineEvent[] {
  const statusOrder = ['pending', 'confirmed', 'in_progress', 'completed'];
  const currentIdx = statusOrder.indexOf(status);
  const isCancelled = status === 'cancelled';

  const getStatus = (idx: number): 'completed' | 'current' | 'upcoming' => {
    if (isCancelled) return idx === 0 ? 'completed' : 'upcoming';
    if (idx < currentIdx) return 'completed';
    if (idx === currentIdx) return 'current';
    return 'upcoming';
  };

  return [
    { key: 'created', icon: 'file-document-outline', title: 'Created', status: getStatus(0) },
    { key: 'confirmed', icon: 'check-circle-outline', title: 'Confirmed', status: getStatus(1) },
    { key: 'checkin', icon: 'door-open', title: 'Check-in', status: getStatus(2) },
    { key: 'completed', icon: 'flag-checkered', title: 'Completed', status: getStatus(3) },
  ];
}

export default function BookingDetailScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    booking_id: string;
    booking_reference?: string;
    destination_name?: string;
    check_in?: string;
    check_out?: string;
    guests?: string;
    total_amount?: string;
    status?: string;
    payment_method?: string;
    hotel_name?: string;
    room_type_name?: string;
    nights?: string;
    created_at?: string;
  }>();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  // Merge params into a usable data object
  const bookingData = booking || {
    id: params.booking_id || '',
    destination_name: params.destination_name || '',
    booking_reference: params.booking_reference || '',
    check_in: params.check_in || '',
    check_out: params.check_out || '',
    guests: parseInt(params.guests || '1', 10),
    total_amount: parseFloat(params.total_amount || '0'),
    status: (params.status || 'confirmed') as Booking['status'],
    payment_method: params.payment_method || '',
    payment_status: 'paid' as const,
    currency: 'KES',
    accommodation: params.hotel_name
      ? {
          name: params.hotel_name,
          type: 'hotel',
          room_type: params.room_type_name || undefined,
          address: '',
        }
      : undefined,
    created_at: params.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
    user_id: '',
    destination_id: '',
  };

  useEffect(() => {
    fetchBooking();
  }, []);

  const fetchBooking = async () => {
    if (!params.booking_id) {
      setLoading(false);
      return;
    }
    try {
      const data = await BookingsService.get(params.booking_id);
      setBooking(data);
    } catch {
      // Use params data as fallback
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return 'N/A';
    const d = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getNights = () => {
    if (params.nights) return parseInt(params.nights, 10);
    if (!bookingData.check_in || !bookingData.check_out) return 0;
    const start = new Date(bookingData.check_in);
    const end = new Date(bookingData.check_out);
    return Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  };

  const getCashbackEstimate = () => {
    return Math.round(bookingData.total_amount * 0.03);
  };

  const handleCancel = () => {
    Alert.alert(
      'Cancel Booking',
      'Cancellation Policy:\n\n- More than 7 days before check-in: Full refund\n- 3-7 days before: 50% refund\n- Less than 3 days: No refund\n\nDo you want to proceed?',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            setCancelling(true);
            try {
              await BookingsService.cancel(bookingData.id);
              Alert.alert('Cancelled', 'Your booking has been cancelled.');
              router.back();
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Failed to cancel booking.');
            } finally {
              setCancelling(false);
            }
          },
        },
      ]
    );
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `My trip to ${bookingData.destination_name}\nDates: ${formatDate(bookingData.check_in)} - ${formatDate(bookingData.check_out)}\nBooking Ref: ${bookingData.booking_reference || 'N/A'}\n\nBooked with TravelSaver!`,
        title: `Trip to ${bookingData.destination_name}`,
      });
    } catch {
      // User cancelled share
    }
  };

  const handleViewTimeline = () => {
    router.push({
      pathname: '/booking/timeline',
      params: {
        booking_id: bookingData.id,
        booking_reference: bookingData.booking_reference || '',
        destination_name: bookingData.destination_name,
        check_in: bookingData.check_in,
        check_out: bookingData.check_out,
        guests: String(bookingData.guests),
        total_amount: String(bookingData.total_amount),
        status: bookingData.status,
        created_at: bookingData.created_at,
      },
    });
  };

  const handleContactSupport = () => {
    router.push('/support');
  };

  const statusColor = STATUS_COLORS[bookingData.status] || STATUS_COLORS.pending;
  const miniTimeline = getMiniTimeline(bookingData.status);
  const showCancel = bookingData.status === 'pending' || bookingData.status === 'confirmed';

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 12, color: COLORS.gray500 }}>Loading booking details...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Booking Details</Text>
        <TouchableOpacity onPress={handleShare} style={styles.shareBtn}>
          <MaterialCommunityIcons name="share-variant" size={22} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Destination Hero */}
        <View style={[styles.heroCard, { backgroundColor: theme.card }]}>
          <View style={styles.heroImagePlaceholder}>
            <MaterialCommunityIcons name="image-area" size={48} color={COLORS.gray300} />
          </View>
          <View style={styles.heroContent}>
            <View style={styles.heroRow}>
              <Text style={[styles.heroTitle, { color: theme.text }]}>{bookingData.destination_name}</Text>
              <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
                <Text style={[styles.statusBadgeText, { color: statusColor.text }]}>
                  {(bookingData.status ?? 'unknown').charAt(0).toUpperCase() + (bookingData.status ?? 'unknown').slice(1).replace('_', ' ')}
                </Text>
              </View>
            </View>
            {bookingData.booking_reference && (
              <View style={styles.refRow}>
                <MaterialCommunityIcons name="identifier" size={16} color={COLORS.primary} />
                <Text style={styles.refText}>{bookingData.booking_reference}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Dates & Travelers */}
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <View style={styles.infoGrid}>
            <View style={styles.infoItem}>
              <MaterialCommunityIcons name="calendar-arrow-right" size={20} color={COLORS.primary} />
              <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>Check-in</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{formatDate(bookingData.check_in)}</Text>
            </View>
            <View style={styles.infoItem}>
              <MaterialCommunityIcons name="calendar-arrow-left" size={20} color={COLORS.primary} />
              <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>Check-out</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{formatDate(bookingData.check_out)}</Text>
            </View>
            <View style={styles.infoItem}>
              <MaterialCommunityIcons name="moon-waning-crescent" size={20} color={COLORS.primary} />
              <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>Nights</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{getNights()}</Text>
            </View>
            <View style={styles.infoItem}>
              <MaterialCommunityIcons name="account-multiple" size={20} color={COLORS.primary} />
              <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>Travelers</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{bookingData.guests}</Text>
            </View>
          </View>
        </View>

        {/* Accommodation */}
        {bookingData.accommodation && (
          <View style={[styles.card, { backgroundColor: theme.card }]}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Accommodation</Text>
            <View style={styles.accomRow}>
              <View style={styles.accomIcon}>
                <MaterialCommunityIcons name="bed" size={22} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.accomName, { color: theme.text }]}>{bookingData.accommodation.name}</Text>
                {bookingData.accommodation.room_type && (
                  <Text style={[styles.accomMeta, { color: theme.textSecondary }]}>{bookingData.accommodation.room_type}</Text>
                )}
                {bookingData.accommodation.address ? (
                  <Text style={[styles.accomMeta, { color: theme.textSecondary }]}>{bookingData.accommodation.address}</Text>
                ) : null}
              </View>
            </View>
          </View>
        )}

        {/* Payment Summary */}
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Payment Summary</Text>
          <View style={styles.paymentRows}>
            <View style={styles.paymentRow}>
              <Text style={[styles.paymentLabel, { color: theme.textSecondary }]}>Total Paid</Text>
              <Text style={[styles.paymentValue, { color: theme.text }]}>
                {bookingData.currency} {bookingData.total_amount.toLocaleString()}
              </Text>
            </View>
            <View style={styles.paymentRow}>
              <Text style={[styles.paymentLabel, { color: theme.textSecondary }]}>Payment Method</Text>
              <Text style={[styles.paymentValue, { color: theme.text }]}>
                {PAYMENT_METHOD_LABELS[bookingData.payment_method || ''] || bookingData.payment_method || 'N/A'}
              </Text>
            </View>
            <View style={styles.paymentRow}>
              <Text style={[styles.paymentLabel, { color: theme.textSecondary }]}>Payment Status</Text>
              <View style={[styles.paidBadge]}>
                <MaterialCommunityIcons name="check-circle" size={14} color={COLORS.success} />
                <Text style={styles.paidBadgeText}>
                  {(bookingData.payment_status ?? 'unknown').charAt(0).toUpperCase() + (bookingData.payment_status ?? 'unknown').slice(1)}
                </Text>
              </View>
            </View>
            <View style={[styles.paymentRow, styles.cashbackRow]}>
              <View style={styles.cashbackLabel}>
                <MaterialCommunityIcons name="cash-multiple" size={16} color={COLORS.success} />
                <Text style={styles.cashbackLabelText}>Cashback Earned</Text>
              </View>
              <Text style={styles.cashbackValue}>
                + KES {getCashbackEstimate().toLocaleString()}
              </Text>
            </View>
          </View>
        </View>

        {/* Mini Timeline */}
        <TouchableOpacity
          style={[styles.card, { backgroundColor: theme.card }]}
          onPress={handleViewTimeline}
          activeOpacity={0.7}
        >
          <View style={styles.timelineHeader}>
            <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 0 }]}>Trip Timeline</Text>
            <View style={styles.viewTimelineBtn}>
              <Text style={styles.viewTimelineBtnText}>View Full</Text>
              <MaterialCommunityIcons name="chevron-right" size={16} color={COLORS.primary} />
            </View>
          </View>
          <View style={styles.miniTimeline}>
            {miniTimeline.map((event, index) => {
              const isCompleted = event.status === 'completed';
              const isCurrent = event.status === 'current';
              const isLast = index === miniTimeline.length - 1;

              return (
                <View key={event.key} style={styles.miniTimelineItem}>
                  <View
                    style={[
                      styles.miniDot,
                      isCompleted && { backgroundColor: COLORS.success },
                      isCurrent && { backgroundColor: COLORS.primary },
                      !isCompleted && !isCurrent && { backgroundColor: COLORS.gray300 },
                    ]}
                  >
                    {isCompleted && (
                      <MaterialCommunityIcons name="check" size={10} color={COLORS.white} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.miniLabel,
                      { color: theme.textSecondary },
                      (isCompleted || isCurrent) && { color: theme.text, fontWeight: '600' },
                    ]}
                  >
                    {event.title}
                  </Text>
                  {!isLast && (
                    <View
                      style={[
                        styles.miniConnector,
                        isCompleted ? { backgroundColor: COLORS.success } : { backgroundColor: COLORS.gray300 },
                      ]}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </TouchableOpacity>

        {/* Leave a Review CTA (completed bookings) */}
        {bookingData.status === 'completed' && (
          <TouchableOpacity
            style={[styles.card, styles.reviewCta, { backgroundColor: theme.card }]}
            onPress={() => {
              const destId = bookingData.destination_id || (booking as any)?.destination_id;
              if (destId) {
                router.push({
                  pathname: `/destination/${destId}`,
                  params: { showReview: 'true' },
                });
              } else {
                Alert.alert('Unable to navigate', 'Destination information is not available.');
              }
            }}
            activeOpacity={0.7}
          >
            <View style={styles.reviewCtaIcon}>
              <MaterialCommunityIcons name="star-circle" size={32} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.reviewCtaTitle, { color: theme.text }]}>
                How was your trip?
              </Text>
              <Text style={[styles.reviewCtaSubtitle, { color: theme.textSecondary }]}>
                Share your experience and help other travelers
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={24} color={COLORS.primary} />
          </TouchableOpacity>
        )}

        {/* Cancel Section */}
        {showCancel && (
          <View style={[styles.card, { backgroundColor: theme.card }]}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Cancellation Policy</Text>
            <View style={styles.policyRow}>
              <MaterialCommunityIcons name="check-circle" size={16} color={COLORS.success} />
              <Text style={[styles.policyText, { color: theme.textSecondary }]}>
                More than 7 days before check-in: Full refund
              </Text>
            </View>
            <View style={styles.policyRow}>
              <MaterialCommunityIcons name="alert-circle" size={16} color={COLORS.warning} />
              <Text style={[styles.policyText, { color: theme.textSecondary }]}>
                3-7 days before: 50% refund
              </Text>
            </View>
            <View style={styles.policyRow}>
              <MaterialCommunityIcons name="close-circle" size={16} color={COLORS.error} />
              <Text style={[styles.policyText, { color: theme.textSecondary }]}>
                Less than 3 days: No refund
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Footer Actions */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        {showCancel && (
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={handleCancel}
            disabled={cancelling}
          >
            {cancelling ? (
              <ActivityIndicator size="small" color={COLORS.error} />
            ) : (
              <>
                <MaterialCommunityIcons name="close-circle-outline" size={18} color={COLORS.error} />
                <Text style={styles.cancelButtonText}>Cancel Booking</Text>
              </>
            )}
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.supportButton} onPress={handleContactSupport}>
          <MaterialCommunityIcons name="headset" size={18} color={COLORS.white} />
          <Text style={styles.supportButtonText}>Contact Support</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.gray50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  shareBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 160,
  },

  heroCard: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    ...SHADOWS.small,
  },
  heroImagePlaceholder: {
    height: 160,
    backgroundColor: COLORS.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroContent: {
    padding: 16,
  },
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroTitle: { fontSize: 20, fontWeight: '800', flex: 1, marginRight: 8 },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusBadgeText: { fontSize: 12, fontWeight: '700' },
  refRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  refText: { fontSize: 14, fontWeight: '700', color: COLORS.primary, letterSpacing: 1 },

  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    ...SHADOWS.small,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },

  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  infoItem: {
    width: '47%',
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.gray50,
    gap: 4,
  },
  infoLabel: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  infoValue: { fontSize: 13, fontWeight: '700' },

  accomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  accomIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  accomName: { fontSize: 15, fontWeight: '700' },
  accomMeta: { fontSize: 13, marginTop: 2 },

  paymentRows: { gap: 0 },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  paymentLabel: { fontSize: 13 },
  paymentValue: { fontSize: 14, fontWeight: '700' },
  paidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  paidBadgeText: { fontSize: 13, fontWeight: '700', color: COLORS.success },
  cashbackRow: {
    marginTop: 4,
    backgroundColor: `${COLORS.success}08`,
    marginHorizontal: -16,
    paddingHorizontal: 16,
    borderBottomWidth: 0,
    borderRadius: 10,
  },
  cashbackLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cashbackLabelText: { fontSize: 13, fontWeight: '600', color: COLORS.success },
  cashbackValue: { fontSize: 14, fontWeight: '800', color: COLORS.success },

  timelineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  viewTimelineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewTimelineBtnText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },

  miniTimeline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniTimelineItem: {
    alignItems: 'center',
    flex: 1,
    position: 'relative',
  },
  miniDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  miniLabel: { fontSize: 11, fontWeight: '500', textAlign: 'center' },
  miniConnector: {
    position: 'absolute',
    top: 9,
    left: '60%',
    right: '-40%',
    height: 2,
    zIndex: -1,
  },

  reviewCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderStyle: 'dashed',
  },
  reviewCtaIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: `${COLORS.primary}12`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reviewCtaTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  reviewCtaSubtitle: {
    fontSize: 12,
  },

  policyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  policyText: { fontSize: 13, flex: 1 },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    borderTopWidth: 1,
    gap: 10,
    ...SHADOWS.medium,
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.error,
    paddingVertical: 12,
  },
  cancelButtonText: { fontSize: 15, fontWeight: '700', color: COLORS.error },
  supportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
  },
  supportButtonText: { fontSize: 15, fontWeight: '700', color: COLORS.white },
});
