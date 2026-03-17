import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { useTheme } from '../../contexts/ThemeContext';

interface TimelineEvent {
  key: string;
  icon: string;
  title: string;
  description: string;
  timestamp: string | null;
  status: 'completed' | 'current' | 'upcoming';
}

function getTimelineEvents(params: {
  status: string;
  created_at: string;
  check_in: string;
  check_out: string;
}): TimelineEvent[] {
  const { status, created_at, check_in, check_out } = params;

  const statusOrder = ['pending', 'confirmed', 'in_progress', 'completed'];
  const currentIdx = statusOrder.indexOf(status);
  const isCancelled = status === 'cancelled';

  const getEventStatus = (idx: number): 'completed' | 'current' | 'upcoming' => {
    if (isCancelled) return idx === 0 ? 'completed' : 'upcoming';
    if (idx < currentIdx) return 'completed';
    if (idx === currentIdx) return 'current';
    return 'upcoming';
  };

  return [
    {
      key: 'created',
      icon: 'file-document-outline',
      title: 'Booking Created',
      description: 'Your booking request has been submitted.',
      timestamp: created_at || null,
      status: isCancelled ? 'completed' : getEventStatus(0),
    },
    {
      key: 'payment',
      icon: 'credit-card-check-outline',
      title: 'Payment Received',
      description: 'Payment has been processed successfully.',
      timestamp: created_at || null,
      status: isCancelled ? 'completed' : getEventStatus(0),
    },
    {
      key: 'confirmed',
      icon: 'check-circle-outline',
      title: 'Booking Confirmed',
      description: 'Your reservation has been confirmed by the property.',
      timestamp: currentIdx >= 1 ? created_at : null,
      status: getEventStatus(1),
    },
    {
      key: 'checkin',
      icon: 'door-open',
      title: 'Check-in',
      description: `Scheduled for ${formatDateShort(check_in)}.`,
      timestamp: currentIdx >= 2 ? check_in : null,
      status: getEventStatus(2),
    },
    {
      key: 'completed',
      icon: 'flag-checkered',
      title: 'Trip Completed',
      description: `Check-out on ${formatDateShort(check_out)}. We hope you enjoyed your stay!`,
      timestamp: currentIdx >= 3 ? check_out : null,
      status: getEventStatus(3),
    },
  ];
}

function formatDateShort(dateStr: string | null): string {
  if (!dateStr) return 'TBD';
  const d = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTimestamp(dateStr: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function PulseIndicator() {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.4,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        timelineStyles.pulseRing,
        { transform: [{ scale: pulse }] },
      ]}
    />
  );
}

export default function TimelineScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    booking_id: string;
    booking_reference: string;
    destination_name: string;
    check_in: string;
    check_out: string;
    guests: string;
    total_amount: string;
    status: string;
    created_at: string;
  }>();

  const events = getTimelineEvents({
    status: params.status || 'pending',
    created_at: params.created_at || new Date().toISOString(),
    check_in: params.check_in || '',
    check_out: params.check_out || '',
  });

  const handleCancel = () => {
    Alert.alert(
      'Cancel Booking',
      'Are you sure you want to cancel this booking? Refund policy applies.',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: () => {
            Alert.alert('Cancelled', 'Your cancellation request has been submitted.');
            router.back();
          },
        },
      ]
    );
  };

  const handleContactSupport = () => {
    router.push('/support');
  };

  const handleLeaveReview = () => {
    Alert.alert('Leave Review', 'Review feature coming soon!');
  };

  const currentStatus = params.status || 'pending';
  const showCancel = currentStatus === 'pending' || currentStatus === 'confirmed';
  const showReview = currentStatus === 'completed';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Trip Timeline</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Booking Summary Card */}
        <View style={[styles.summaryCard, { backgroundColor: theme.card }]}>
          <View style={styles.summaryRow}>
            <MaterialCommunityIcons name="map-marker" size={20} color={COLORS.primary} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Destination</Text>
              <Text style={[styles.summaryValue, { color: theme.text }]}>{params.destination_name || 'N/A'}</Text>
            </View>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryRow}>
            <MaterialCommunityIcons name="calendar-range" size={20} color={COLORS.primary} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Dates</Text>
              <Text style={[styles.summaryValue, { color: theme.text }]}>
                {formatDateShort(params.check_in)} - {formatDateShort(params.check_out)}
              </Text>
            </View>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryRow}>
            <MaterialCommunityIcons name="identifier" size={20} color={COLORS.primary} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Reference</Text>
              <Text style={[styles.summaryValue, { color: COLORS.primary }]}>
                {params.booking_reference || 'N/A'}
              </Text>
            </View>
          </View>
        </View>

        {/* Timeline */}
        <View style={[styles.timelineCard, { backgroundColor: theme.card }]}>
          <Text style={[styles.timelineTitle, { color: theme.text }]}>Booking Progress</Text>

          {events.map((event, index) => {
            const isLast = index === events.length - 1;
            const isCompleted = event.status === 'completed';
            const isCurrent = event.status === 'current';

            return (
              <View key={event.key} style={timelineStyles.eventRow}>
                {/* Line + Dot Column */}
                <View style={timelineStyles.lineColumn}>
                  {/* Dot */}
                  <View
                    style={[
                      timelineStyles.dot,
                      isCompleted && timelineStyles.dotCompleted,
                      isCurrent && timelineStyles.dotCurrent,
                      !isCompleted && !isCurrent && timelineStyles.dotUpcoming,
                    ]}
                  >
                    {isCurrent && <PulseIndicator />}
                    {isCompleted && (
                      <MaterialCommunityIcons name="check" size={12} color={COLORS.white} />
                    )}
                    {isCurrent && (
                      <MaterialCommunityIcons name={event.icon as any} size={12} color={COLORS.white} />
                    )}
                  </View>
                  {/* Connector Line */}
                  {!isLast && (
                    <View
                      style={[
                        timelineStyles.connector,
                        isCompleted ? timelineStyles.connectorSolid : timelineStyles.connectorDashed,
                      ]}
                    />
                  )}
                </View>

                {/* Content Column */}
                <View style={[timelineStyles.content, isLast && { paddingBottom: 0 }]}>
                  <View style={timelineStyles.eventHeader}>
                    <View
                      style={[
                        timelineStyles.iconCircle,
                        isCompleted && { backgroundColor: `${COLORS.success}15` },
                        isCurrent && { backgroundColor: `${COLORS.primary}15` },
                        !isCompleted && !isCurrent && { backgroundColor: COLORS.gray100 },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={event.icon as any}
                        size={18}
                        color={
                          isCompleted
                            ? COLORS.success
                            : isCurrent
                              ? COLORS.primary
                              : COLORS.gray400
                        }
                      />
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text
                        style={[
                          timelineStyles.eventTitle,
                          { color: theme.text },
                          !isCompleted && !isCurrent && { color: theme.textSecondary },
                        ]}
                      >
                        {event.title}
                      </Text>
                      {event.timestamp && (
                        <Text style={[timelineStyles.eventTimestamp, { color: theme.textSecondary }]}>
                          {formatTimestamp(event.timestamp)}
                        </Text>
                      )}
                    </View>
                    {isCompleted && (
                      <View style={timelineStyles.completedBadge}>
                        <Text style={timelineStyles.completedBadgeText}>Done</Text>
                      </View>
                    )}
                    {isCurrent && (
                      <View style={timelineStyles.currentBadge}>
                        <Text style={timelineStyles.currentBadgeText}>Current</Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={[
                      timelineStyles.eventDescription,
                      { color: theme.textSecondary },
                      !isCompleted && !isCurrent && { opacity: 0.6 },
                    ]}
                  >
                    {event.description}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Footer Actions */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        {showCancel && (
          <TouchableOpacity style={styles.cancelButton} onPress={handleCancel}>
            <MaterialCommunityIcons name="close-circle-outline" size={18} color={COLORS.error} />
            <Text style={styles.cancelButtonText}>Cancel Booking</Text>
          </TouchableOpacity>
        )}
        {showReview && (
          <TouchableOpacity style={styles.reviewButton} onPress={handleLeaveReview}>
            <MaterialCommunityIcons name="star-outline" size={18} color={COLORS.accent} />
            <Text style={styles.reviewButtonText}>Leave Review</Text>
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

const timelineStyles = StyleSheet.create({
  eventRow: {
    flexDirection: 'row',
  },
  lineColumn: {
    width: 24,
    alignItems: 'center',
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  dotCompleted: {
    backgroundColor: COLORS.success,
  },
  dotCurrent: {
    backgroundColor: COLORS.primary,
  },
  dotUpcoming: {
    backgroundColor: COLORS.gray300,
    width: 16,
    height: 16,
    borderRadius: 8,
    marginHorizontal: 4,
  },
  pulseRing: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: `${COLORS.primary}20`,
  },
  connector: {
    flex: 1,
    width: 2,
    minHeight: 40,
  },
  connectorSolid: {
    backgroundColor: COLORS.success,
  },
  connectorDashed: {
    backgroundColor: COLORS.gray300,
    borderStyle: 'dashed',
  },
  content: {
    flex: 1,
    paddingLeft: 12,
    paddingBottom: 24,
  },
  eventHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  eventTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  eventTimestamp: {
    fontSize: 12,
    marginTop: 2,
  },
  eventDescription: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
    marginLeft: 46,
  },
  completedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: `${COLORS.success}15`,
  },
  completedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.success,
  },
  currentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: `${COLORS.primary}15`,
  },
  currentBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
});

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
  scrollContent: {
    padding: 16,
    paddingBottom: 160,
  },
  summaryCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    ...SHADOWS.small,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: COLORS.gray100,
    marginVertical: 4,
  },
  timelineCard: {
    borderRadius: 16,
    padding: 16,
    ...SHADOWS.small,
  },
  timelineTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 20,
  },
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
  reviewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.accent,
    paddingVertical: 12,
  },
  reviewButtonText: { fontSize: 15, fontWeight: '700', color: COLORS.accent },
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
