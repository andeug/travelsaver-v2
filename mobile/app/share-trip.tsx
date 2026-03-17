import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Share,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS } from '../constants/colors';
import { useTheme } from '../contexts/ThemeContext';
import { BookingsService, Booking } from '../services/bookings';

export default function ShareTripScreen() {
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBooking = useCallback(async () => {
    if (!bookingId) {
      setError('No booking specified');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const data = await BookingsService.get(bookingId);
      setBooking(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load booking');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    fetchBooking();
  }, [fetchBooking]);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const getShareMessage = (): string => {
    if (!booking) return '';
    const checkIn = formatDate(booking.check_in);
    const checkOut = formatDate(booking.check_out);
    return `I'm traveling to ${booking.destination_name}! ${checkIn} - ${checkOut}. Planned with TravelSaver.`;
  };

  const getShareUrl = (): string => {
    return `https://travelsaver.app/trips/${bookingId}`;
  };

  const handleShare = async (platform?: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const message = getShareMessage();
    const url = getShareUrl();

    try {
      await Share.share(
        {
          message: Platform.OS === 'ios' ? message : `${message}\n${url}`,
          url: Platform.OS === 'ios' ? url : undefined,
          title: `Trip to ${booking?.destination_name || 'my destination'}`,
        },
        {
          dialogTitle: 'Share your trip',
          subject: `Trip to ${booking?.destination_name || 'my destination'}`,
        }
      );
    } catch (e: any) {
      if (e.message !== 'User did not share') {
        Alert.alert('Error', 'Failed to share. Please try again.');
      }
    }
  };

  const handleCopyLink = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      // Use Share API with just the URL for a copy-like experience
      const url = getShareUrl();
      await Share.share({ message: url });
    } catch (e: any) {
      if (e.message !== 'User did not share') {
        Alert.alert('Error', 'Failed to copy link.');
      }
    }
  };

  const shareOptions: Array<{
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    label: string;
    color: string;
    onPress: () => void;
  }> = [
    { icon: 'whatsapp', label: 'WhatsApp', color: '#25D366', onPress: () => handleShare('whatsapp') },
    { icon: 'instagram', label: 'Instagram', color: '#E4405F', onPress: () => handleShare('instagram') },
    { icon: 'twitter', label: 'Twitter', color: '#1DA1F2', onPress: () => handleShare('twitter') },
    { icon: 'link-variant', label: 'Copy Link', color: theme.primary, onPress: handleCopyLink },
    { icon: 'dots-horizontal', label: 'More', color: theme.textSecondary, onPress: () => handleShare() },
  ];

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.centered, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (error || !booking) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Share Trip</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={[styles.centered, { flex: 1 }]}>
          <MaterialCommunityIcons name="alert-circle-outline" size={48} color={COLORS.error} />
          <Text style={[styles.errorText, { color: theme.textSecondary }]}>
            {error || 'Booking not found'}
          </Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchBooking}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Share Trip</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        {/* Shareable Trip Card */}
        <View style={[styles.tripCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {/* Destination Image Placeholder */}
          <View style={[styles.cardImagePlaceholder, { backgroundColor: isDark ? theme.background : COLORS.gray100 }]}>
            <MaterialCommunityIcons name="airplane-takeoff" size={48} color={theme.primary} />
          </View>

          {/* Card Details */}
          <View style={styles.cardDetails}>
            <Text style={[styles.cardDestination, { color: theme.text }]}>
              {booking.destination_name}
            </Text>

            <View style={styles.cardDatesRow}>
              <MaterialCommunityIcons name="calendar-range" size={16} color={theme.textSecondary} />
              <Text style={[styles.cardDates, { color: theme.textSecondary }]}>
                {formatDate(booking.check_in)} - {formatDate(booking.check_out)}
              </Text>
            </View>

            {booking.guests > 0 && (
              <View style={styles.cardDatesRow}>
                <MaterialCommunityIcons name="account-group" size={16} color={theme.textSecondary} />
                <Text style={[styles.cardDates, { color: theme.textSecondary }]}>
                  {booking.guests} {booking.guests === 1 ? 'guest' : 'guests'}
                </Text>
              </View>
            )}

            {/* Branding */}
            <View style={[styles.brandingRow, { borderTopColor: theme.border }]}>
              <MaterialCommunityIcons name="airplane" size={16} color={theme.primary} />
              <Text style={[styles.brandingText, { color: theme.primary }]}>
                Planned with TravelSaver
              </Text>
            </View>
          </View>
        </View>

        {/* Share Options */}
        <Text style={[styles.shareLabel, { color: theme.textSecondary }]}>Share via</Text>
        <View style={styles.shareOptionsRow}>
          {shareOptions.map((option) => (
            <TouchableOpacity
              key={option.label}
              style={styles.shareOption}
              onPress={option.onPress}
              activeOpacity={0.7}
            >
              <View style={[styles.shareIconBg, { backgroundColor: `${option.color}15` }]}>
                <MaterialCommunityIcons name={option.icon} size={28} color={option.color} />
              </View>
              <Text style={[styles.shareOptionLabel, { color: theme.textSecondary }]}>
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  content: { flex: 1, padding: 20 },

  // Trip Card
  tripCard: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    ...SHADOWS.medium,
  },
  cardImagePlaceholder: {
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardDetails: { padding: 20 },
  cardDestination: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 12,
  },
  cardDatesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  cardDates: { fontSize: 14, fontWeight: '500' },
  brandingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  brandingText: { fontSize: 13, fontWeight: '700' },

  // Share Options
  shareLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 28,
    marginBottom: 16,
  },
  shareOptionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  shareOption: {
    alignItems: 'center',
    gap: 8,
  },
  shareIconBg: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shareOptionLabel: { fontSize: 11, fontWeight: '600' },

  // Error state
  errorText: { fontSize: 15, marginTop: 12, textAlign: 'center' },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
  },
  retryText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
});
