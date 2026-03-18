import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Platform,
  Share,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS } from '../../constants/colors';
import { useTheme } from '../../contexts/ThemeContext';

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  mpesa: 'M-Pesa',
  card: 'Credit/Debit Card',
  wallet: 'TravelSaver Wallet',
  paypal: 'PayPal',
};

export default function ConfirmationScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    booking_id: string;
    booking_reference: string;
    destination_name: string;
    hotel_name: string;
    room_type_name: string;
    check_in: string;
    check_out: string;
    guests: string;
    nights: string;
    total_amount: string;
    payment_method: string;
    status: string;
  }>();

  const [copied, setCopied] = useState(false);

  // Animations
  const checkScale = useRef(new Animated.Value(0)).current;
  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(30)).current;
  const confettiOpacity = useRef(new Animated.Value(0)).current;
  const confettiScale = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    // Trigger haptic celebration
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // Success animation sequence
    Animated.sequence([
      Animated.spring(checkScale, {
        toValue: 1,
        friction: 4,
        tension: 100,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(fadeIn, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(slideUp, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Confetti burst animation
    Animated.sequence([
      Animated.delay(200),
      Animated.parallel([
        Animated.timing(confettiOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(confettiScale, {
          toValue: 1,
          friction: 5,
          tension: 80,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(1500),
      Animated.timing(confettiOpacity, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleCopyReference = async () => {
    if (params.booking_reference) {
      await Clipboard.setStringAsync(params.booking_reference);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Confetti Burst */}
        <Animated.View
          style={[
            styles.confettiBurst,
            { opacity: confettiOpacity, transform: [{ scale: confettiScale }] },
          ]}
          pointerEvents="none"
        >
          {['#FFD700', '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7'].map((color, i) => (
            <View
              key={i}
              style={[
                styles.confettiDot,
                {
                  backgroundColor: color,
                  top: 20 + Math.sin(i * 1.05) * 45,
                  left: 20 + Math.cos(i * 1.05) * 45,
                  width: 8 + (i % 3) * 4,
                  height: 8 + (i % 3) * 4,
                  borderRadius: i % 2 === 0 ? 10 : 2,
                },
              ]}
            />
          ))}
        </Animated.View>

        {/* Success Animation */}
        <Animated.View
          style={[
            styles.successCircle,
            { transform: [{ scale: checkScale }] },
          ]}
        >
          <View style={styles.successCircleInner}>
            <MaterialCommunityIcons name="check" size={48} color={COLORS.white} />
          </View>
        </Animated.View>

        <Animated.View style={{ opacity: fadeIn, transform: [{ translateY: slideUp }] }}>
          <Text style={styles.successTitle}>Booking Confirmed!</Text>
          <Text style={styles.successSubtitle}>
            Your booking has been successfully created and confirmed.
          </Text>

          {/* Booking Reference */}
          <View style={[styles.referenceCard, { backgroundColor: theme.card }]}>
            <Text style={styles.referenceLabel}>Booking Reference</Text>
            <Text style={styles.referenceValue}>{params.booking_reference || 'N/A'}</Text>
            <TouchableOpacity style={styles.copyBtn} onPress={handleCopyReference}>
              <MaterialCommunityIcons
                name={copied ? 'check-circle' : 'content-copy'}
                size={16}
                color={copied ? COLORS.success : COLORS.primary}
              />
              <Text style={[styles.copyText, copied && { color: COLORS.success }]}>
                {copied ? 'Copied!' : 'Copy'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Booking Details */}
          <View style={[styles.detailsCard, { backgroundColor: theme.card }]}>
            <Text style={styles.detailsTitle}>Booking Details</Text>

            <View style={styles.detailRow}>
              <View style={styles.detailIconCol}>
                <MaterialCommunityIcons name="map-marker" size={18} color={COLORS.primary} />
              </View>
              <View style={styles.detailInfoCol}>
                <Text style={styles.detailLabel}>Destination</Text>
                <Text style={styles.detailValue}>{params.destination_name}</Text>
              </View>
            </View>

            <View style={styles.detailRow}>
              <View style={styles.detailIconCol}>
                <MaterialCommunityIcons name="bed" size={18} color={COLORS.primary} />
              </View>
              <View style={styles.detailInfoCol}>
                <Text style={styles.detailLabel}>Accommodation</Text>
                <Text style={styles.detailValue}>{params.hotel_name}</Text>
                <Text style={styles.detailMeta}>{params.room_type_name}</Text>
              </View>
            </View>

            <View style={styles.detailRow}>
              <View style={styles.detailIconCol}>
                <MaterialCommunityIcons name="calendar-range" size={18} color={COLORS.primary} />
              </View>
              <View style={styles.detailInfoCol}>
                <Text style={styles.detailLabel}>Dates</Text>
                <Text style={styles.detailValue}>
                  {formatDate(params.check_in)} - {formatDate(params.check_out)}
                </Text>
                <Text style={styles.detailMeta}>{params.nights} night{parseInt(params.nights || '1') > 1 ? 's' : ''}</Text>
              </View>
            </View>

            <View style={styles.detailRow}>
              <View style={styles.detailIconCol}>
                <MaterialCommunityIcons name="account-group" size={18} color={COLORS.primary} />
              </View>
              <View style={styles.detailInfoCol}>
                <Text style={styles.detailLabel}>Travelers</Text>
                <Text style={styles.detailValue}>{params.guests} traveler{parseInt(params.guests || '1') > 1 ? 's' : ''}</Text>
              </View>
            </View>

            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <View style={styles.detailIconCol}>
                <MaterialCommunityIcons name="credit-card-check" size={18} color={COLORS.success} />
              </View>
              <View style={styles.detailInfoCol}>
                <Text style={styles.detailLabel}>Payment</Text>
                <Text style={styles.detailValue}>
                  KES {parseFloat(params.total_amount || '0').toLocaleString()}
                </Text>
                <Text style={styles.detailMeta}>
                  via {PAYMENT_METHOD_LABELS[params.payment_method] || params.payment_method}
                </Text>
              </View>
              <View style={styles.statusBadge}>
                <Text style={styles.statusText}>Paid</Text>
              </View>
            </View>
          </View>

          {/* Cashback Earned */}
          <View style={[styles.cashbackCard, { backgroundColor: theme.card }]}>
            <View style={styles.cashbackIcon}>
              <MaterialCommunityIcons name="cash-multiple" size={22} color={COLORS.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cashbackLabel}>Estimated Cashback</Text>
              <Text style={styles.cashbackValue}>
                + KES {Math.round(parseFloat(params.total_amount || '0') * 0.03).toLocaleString()}
              </Text>
            </View>
            <Text style={styles.cashbackPercent}>3%</Text>
          </View>

          {/* Info Note */}
          <View style={styles.infoNote}>
            <MaterialCommunityIcons name="email-outline" size={18} color={COLORS.info} />
            <Text style={styles.infoNoteText}>
              A confirmation email has been sent with your booking details and e-ticket.
            </Text>
          </View>
        </Animated.View>
      </ScrollView>

      {/* Footer Buttons */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={styles.viewDetailsButton}
          onPress={() => {
            router.push({
              pathname: '/booking/detail',
              params: {
                booking_id: params.booking_id || '',
                booking_reference: params.booking_reference || '',
                destination_name: params.destination_name || '',
                check_in: params.check_in || '',
                check_out: params.check_out || '',
                guests: params.guests || '1',
                total_amount: params.total_amount || '0',
                status: params.status || 'confirmed',
                payment_method: params.payment_method || '',
                hotel_name: params.hotel_name || '',
                room_type_name: params.room_type_name || '',
                nights: params.nights || '',
              },
            });
          }}
        >
          <MaterialCommunityIcons name="file-document-outline" size={18} color={COLORS.primary} />
          <Text style={styles.viewDetailsText}>View Trip Details</Text>
        </TouchableOpacity>

        <View style={styles.footerRow}>
          <TouchableOpacity
            style={styles.shareButton}
            onPress={async () => {
              try {
                await Share.share({
                  message: `I just booked a trip to ${params.destination_name}!\nDates: ${params.check_in} - ${params.check_out}\nRef: ${params.booking_reference || 'N/A'}\n\nBooked with TravelSaver!`,
                  title: `Trip to ${params.destination_name}`,
                });
              } catch {
                // User cancelled share
              }
            }}
          >
            <MaterialCommunityIcons name="share-variant" size={18} color={COLORS.secondary} />
            <Text style={styles.shareButtonText}>Share</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.calendarButton}
            onPress={() => {
              Alert.alert('Add to Calendar', 'Calendar integration coming soon!');
            }}
          >
            <MaterialCommunityIcons name="calendar-plus" size={18} color={COLORS.accent} />
            <Text style={styles.calendarButtonText}>Calendar</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.viewBookingsButton}
          onPress={() => {
            router.dismissAll();
            router.push('/(tabs)');
            // Navigate to bookings section from home
            setTimeout(() => router.push('/bookings' as any), 100);
          }}
        >
          <MaterialCommunityIcons name="bookmark-multiple-outline" size={18} color={COLORS.primary} />
          <Text style={styles.viewBookingsText}>View All Bookings</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.homeButton}
          onPress={() => {
            router.dismissAll();
            router.push('/(tabs)');
          }}
        >
          <Text style={styles.homeButtonText}>Back to Home</Text>
          <MaterialCommunityIcons name="home" size={18} color={COLORS.white} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: 160,
    alignItems: 'center',
  },

  successCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: `${COLORS.success}15`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  successCircleInner: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.success,
    justifyContent: 'center',
    alignItems: 'center',
  },

  successTitle: { fontSize: 24, fontWeight: '700', color: COLORS.gray900, textAlign: 'center', marginBottom: 8 },
  successSubtitle: { fontSize: 14, color: COLORS.gray500, textAlign: 'center', lineHeight: 20, marginBottom: 24 },

  referenceCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    width: '100%',
    borderWidth: 2,
    borderColor: COLORS.gray100,
    borderStyle: 'dashed',
  },
  referenceLabel: { fontSize: 12, fontWeight: '600', color: COLORS.gray400, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  referenceValue: { fontSize: 24, fontWeight: '700', color: COLORS.primary, letterSpacing: 2, marginBottom: 12 },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: `${COLORS.primary}10` },
  copyText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },

  detailsCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    width: '100%',
    marginBottom: 16,
    ...SHADOWS.medium,
  },
  detailsTitle: { fontSize: 16, fontWeight: '700', color: COLORS.gray900, marginBottom: 16 },

  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    gap: 12,
  },
  detailIconCol: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailInfoCol: { flex: 1 },
  detailLabel: { fontSize: 11, fontWeight: '600', color: COLORS.gray400, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
  detailValue: { fontSize: 14, fontWeight: '700', color: COLORS.gray900 },
  detailMeta: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  detailDivider: { height: 1, backgroundColor: COLORS.gray100, marginVertical: 8 },

  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: `${COLORS.success}15`,
    alignSelf: 'center',
  },
  statusText: { fontSize: 12, fontWeight: '700', color: COLORS.success },

  cashbackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: `${COLORS.success}08`,
    width: '100%',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: `${COLORS.success}20`,
  },
  cashbackIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.success}15`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cashbackLabel: { fontSize: 12, fontWeight: '600', color: COLORS.gray500, marginBottom: 2 },
  cashbackValue: { fontSize: 16, fontWeight: '800', color: COLORS.success },
  cashbackPercent: { fontSize: 14, fontWeight: '800', color: COLORS.success, opacity: 0.6 },

  infoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    backgroundColor: `${COLORS.info}08`,
    width: '100%',
  },
  infoNoteText: { flex: 1, fontSize: 13, color: COLORS.gray600, lineHeight: 18 },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    gap: 10,
    ...SHADOWS.medium,
  },
  viewDetailsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.primary,
    paddingVertical: 14,
  },
  viewDetailsText: { fontSize: 15, fontWeight: '700', color: COLORS.primary },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  shareButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.secondary,
    paddingVertical: 12,
  },
  shareButtonText: { fontSize: 14, fontWeight: '700', color: COLORS.secondary },
  calendarButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.accent,
    paddingVertical: 12,
  },
  calendarButtonText: { fontSize: 14, fontWeight: '700', color: COLORS.accent },
  viewBookingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    backgroundColor: `${COLORS.primary}10`,
    paddingVertical: 12,
  },
  viewBookingsText: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  homeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
  },
  homeButtonText: { fontSize: 15, fontWeight: '700', color: COLORS.white },

  confettiBurst: {
    position: 'absolute',
    top: 0,
    width: 130,
    height: 130,
    alignSelf: 'center',
  },
  confettiDot: {
    position: 'absolute',
  },
});
