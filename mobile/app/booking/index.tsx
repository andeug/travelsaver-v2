import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { BookingsService, Destination } from '../../services/bookings';
import { useTheme } from '../../contexts/ThemeContext';

const BOOKING_TYPES = [
  { id: 'trip', label: 'Trip', icon: 'compass-outline' },
  { id: 'hotel', label: 'Hotel', icon: 'bed-outline' },
  { id: 'flight', label: 'Flight', icon: 'airplane' },
  { id: 'package', label: 'Package', icon: 'package-variant' },
];

// Simple calendar helper
function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

interface CalendarProps {
  selectedStart: string | null;
  selectedEnd: string | null;
  onSelectDate: (date: string) => void;
  minDate?: string;
}

function Calendar({ selectedStart, selectedEnd, onSelectDate, minDate }: CalendarProps) {
  const { theme } = useTheme();
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDay = getFirstDayOfMonth(viewYear, viewMonth);
  const minDateObj = minDate ? new Date(minDate) : today;

  const goToPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const goToNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  const formatDate = (day: number) => {
    const m = String(viewMonth + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${viewYear}-${m}-${d}`;
  };

  const isDisabled = (day: number) => {
    const date = new Date(viewYear, viewMonth, day);
    date.setHours(0, 0, 0, 0);
    const min = new Date(minDateObj);
    min.setHours(0, 0, 0, 0);
    return date < min;
  };

  const isSelected = (day: number) => {
    const dateStr = formatDate(day);
    return dateStr === selectedStart || dateStr === selectedEnd;
  };

  const isInRange = (day: number) => {
    if (!selectedStart || !selectedEnd) return false;
    const dateStr = formatDate(day);
    return dateStr > selectedStart && dateStr < selectedEnd;
  };

  const isStart = (day: number) => formatDate(day) === selectedStart;
  const isEnd = (day: number) => formatDate(day) === selectedEnd;

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const canGoPrev = viewYear > today.getFullYear() || viewMonth > today.getMonth();

  return (
    <View>
      <View style={calStyles.header}>
        <TouchableOpacity onPress={goToPrevMonth} disabled={!canGoPrev}>
          <MaterialCommunityIcons name="chevron-left" size={28} color={canGoPrev ? theme.text : COLORS.gray300} />
        </TouchableOpacity>
        <Text style={calStyles.monthLabel}>{MONTH_NAMES[viewMonth]} {viewYear}</Text>
        <TouchableOpacity onPress={goToNextMonth}>
          <MaterialCommunityIcons name="chevron-right" size={28} color={theme.text} />
        </TouchableOpacity>
      </View>

      <View style={calStyles.dayNamesRow}>
        {DAY_NAMES.map((d) => (
          <Text key={d} style={calStyles.dayName}>{d}</Text>
        ))}
      </View>

      <View style={calStyles.grid}>
        {cells.map((day, idx) => {
          if (day === null) {
            return <View key={`empty-${idx}`} style={calStyles.cell} />;
          }
          const disabled = isDisabled(day);
          const selected = isSelected(day);
          const inRange = isInRange(day);
          const start = isStart(day);
          const end = isEnd(day);

          return (
            <TouchableOpacity
              key={day}
              disabled={disabled}
              onPress={() => onSelectDate(formatDate(day))}
              style={[
                calStyles.cell,
                inRange && calStyles.cellInRange,
                selected && calStyles.cellSelected,
                start && calStyles.cellStart,
                end && calStyles.cellEnd,
              ]}
            >
              <Text
                style={[
                  calStyles.cellText,
                  disabled && calStyles.cellTextDisabled,
                  selected && calStyles.cellTextSelected,
                  inRange && calStyles.cellTextInRange,
                ]}
              >
                {day}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const calStyles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingHorizontal: 4 },
  monthLabel: { fontSize: 16, fontWeight: '700', color: COLORS.gray900 },
  dayNamesRow: { flexDirection: 'row', marginBottom: 8 },
  dayName: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', color: COLORS.gray500 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.28%', aspectRatio: 1, justifyContent: 'center', alignItems: 'center', marginVertical: 1 },
  cellSelected: { backgroundColor: COLORS.primary, borderRadius: 20 },
  cellStart: { backgroundColor: COLORS.primary, borderTopLeftRadius: 20, borderBottomLeftRadius: 20 },
  cellEnd: { backgroundColor: COLORS.primary, borderTopRightRadius: 20, borderBottomRightRadius: 20 },
  cellInRange: { backgroundColor: `${COLORS.primary}15` },
  cellText: { fontSize: 14, fontWeight: '500', color: COLORS.gray900 },
  cellTextDisabled: { color: COLORS.gray300 },
  cellTextSelected: { color: COLORS.white, fontWeight: '700' },
  cellTextInRange: { color: COLORS.primary },
});

export default function BookingStartScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { destinationId } = useLocalSearchParams<{ destinationId?: string }>();
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [loadingDest, setLoadingDest] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDestination, setSelectedDestination] = useState<Destination | null>(null);
  const [showDestPicker, setShowDestPicker] = useState(false);
  const [bookingType, setBookingType] = useState('trip');
  const [checkIn, setCheckIn] = useState<string | null>(null);
  const [checkOut, setCheckOut] = useState<string | null>(null);
  const [selectingDate, setSelectingDate] = useState<'start' | 'end'>('start');
  const [guests, setGuests] = useState(1);

  useEffect(() => {
    loadDestinations();
  }, []);

  // Pre-select destination if destinationId is passed via deep link / query param
  useEffect(() => {
    if (destinationId && destinations.length > 0 && !selectedDestination) {
      const match = destinations.find((d) => d.id === destinationId);
      if (match) {
        setSelectedDestination(match);
      }
    }
  }, [destinationId, destinations, selectedDestination]);

  const loadDestinations = async () => {
    setLoadingDest(true);
    try {
      const dests = await BookingsService.getDestinations();
      if (dests.length > 0) {
        setDestinations(dests);
      } else {
        // Fallback destinations
        setDestinations([
          { id: 'dest-1', name: 'Maasai Mara', country: 'Kenya', price_from: 45000, currency: 'KES', rating: 4.9 },
          { id: 'dest-2', name: 'Diani Beach', country: 'Kenya', price_from: 32000, currency: 'KES', rating: 4.7 },
          { id: 'dest-3', name: 'Mount Kenya', country: 'Kenya', price_from: 28000, currency: 'KES', rating: 4.6 },
          { id: 'dest-4', name: 'Amboseli National Park', country: 'Kenya', price_from: 38000, currency: 'KES', rating: 4.8 },
          { id: 'dest-5', name: 'Lake Nakuru', country: 'Kenya', price_from: 25000, currency: 'KES', rating: 4.5 },
          { id: 'dest-6', name: 'Zanzibar', country: 'Tanzania', price_from: 65000, currency: 'KES', rating: 4.8 },
          { id: 'dest-7', name: 'Serengeti', country: 'Tanzania', price_from: 85000, currency: 'KES', rating: 4.9 },
          { id: 'dest-8', name: 'Cape Town', country: 'South Africa', price_from: 120000, currency: 'KES', rating: 4.7 },
        ]);
      }
    } catch (e) {
      console.error('Failed to load destinations:', e);
      setDestinations([
        { id: 'dest-1', name: 'Maasai Mara', country: 'Kenya', price_from: 45000, currency: 'KES', rating: 4.9 },
        { id: 'dest-2', name: 'Diani Beach', country: 'Kenya', price_from: 32000, currency: 'KES', rating: 4.7 },
        { id: 'dest-3', name: 'Mount Kenya', country: 'Kenya', price_from: 28000, currency: 'KES', rating: 4.6 },
        { id: 'dest-4', name: 'Amboseli National Park', country: 'Kenya', price_from: 38000, currency: 'KES', rating: 4.8 },
        { id: 'dest-5', name: 'Lake Nakuru', country: 'Kenya', price_from: 25000, currency: 'KES', rating: 4.5 },
      ]);
    } finally {
      setLoadingDest(false);
    }
  };

  const filteredDestinations = destinations.filter((d) =>
    d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.country.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleDateSelect = (date: string) => {
    if (selectingDate === 'start') {
      setCheckIn(date);
      if (checkOut && date >= checkOut) {
        setCheckOut(null);
      }
      setSelectingDate('end');
    } else {
      if (checkIn && date <= checkIn) {
        setCheckIn(date);
        setCheckOut(null);
        setSelectingDate('end');
      } else {
        setCheckOut(date);
        setSelectingDate('start');
      }
    }
  };

  const formatDisplayDate = (dateStr: string | null) => {
    if (!dateStr) return 'Select date';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getNights = () => {
    if (!checkIn || !checkOut) return 0;
    const start = new Date(checkIn);
    const end = new Date(checkOut);
    return Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  };

  const canProceed = selectedDestination && checkIn && checkOut && guests > 0;

  const handleNext = () => {
    if (!canProceed) {
      Alert.alert('Missing Information', 'Please select a destination, dates, and number of travelers.');
      return;
    }

    router.push({
      pathname: '/booking/accommodation',
      params: {
        destination_id: selectedDestination!.id,
        destination_name: selectedDestination!.name,
        check_in: checkIn!,
        check_out: checkOut!,
        guests: String(guests),
        booking_type: bookingType,
        nights: String(getNights()),
      },
    });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>New Booking</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress */}
      <View style={[styles.progressContainer, { backgroundColor: theme.card }]}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: '25%' }]} />
        </View>
        <Text style={styles.progressLabel}>Step 1 of 4</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Booking Type */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Booking Type</Text>
          <View style={styles.typeGrid}>
            {BOOKING_TYPES.map((type) => (
              <TouchableOpacity
                key={type.id}
                style={[
                  styles.typeCard, { backgroundColor: theme.card },
                  bookingType === type.id && styles.typeCardActive,
                ]}
                onPress={() => setBookingType(type.id)}
              >
                <MaterialCommunityIcons
                  name={type.icon as any}
                  size={28}
                  color={bookingType === type.id ? COLORS.primary : theme.textSecondary}
                />
                <Text
                  style={[
                    styles.typeLabel,
                    bookingType === type.id && styles.typeLabelActive,
                  ]}
                >
                  {type.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Destination */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Destination</Text>
          <TouchableOpacity
            style={styles.destinationSelector}
            onPress={() => setShowDestPicker(true)}
          >
            {selectedDestination ? (
              <View style={styles.destSelected}>
                <MaterialCommunityIcons name="map-marker" size={22} color={COLORS.primary} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.destName}>{selectedDestination.name}</Text>
                  <Text style={styles.destCountry}>{selectedDestination.country}</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />
              </View>
            ) : (
              <View style={styles.destPlaceholder}>
                <MaterialCommunityIcons name="magnify" size={22} color={theme.textSecondary} />
                <Text style={styles.destPlaceholderText}>Search destinations...</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Dates */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Travel Dates</Text>
          <View style={styles.dateRow}>
            <TouchableOpacity
              style={[
                styles.dateBox, { backgroundColor: theme.card },
                selectingDate === 'start' && styles.dateBoxActive,
              ]}
              onPress={() => setSelectingDate('start')}
            >
              <Text style={styles.dateLabel}>Check-in</Text>
              <Text style={[styles.dateValue, checkIn ? styles.dateValueSet : {}]}>
                {formatDisplayDate(checkIn)}
              </Text>
            </TouchableOpacity>
            <MaterialCommunityIcons name="arrow-right" size={20} color={theme.textSecondary} />
            <TouchableOpacity
              style={[
                styles.dateBox, { backgroundColor: theme.card },
                selectingDate === 'end' && styles.dateBoxActive,
              ]}
              onPress={() => setSelectingDate('end')}
            >
              <Text style={styles.dateLabel}>Check-out</Text>
              <Text style={[styles.dateValue, checkOut ? styles.dateValueSet : {}]}>
                {formatDisplayDate(checkOut)}
              </Text>
            </TouchableOpacity>
          </View>
          {getNights() > 0 && (
            <View style={styles.nightsBadge}>
              <MaterialCommunityIcons name="moon-waning-crescent" size={14} color={COLORS.primary} />
              <Text style={styles.nightsText}>{getNights()} night{getNights() > 1 ? 's' : ''}</Text>
            </View>
          )}

          <View style={styles.calendarContainer}>
            <Calendar
              selectedStart={checkIn}
              selectedEnd={checkOut}
              onSelectDate={handleDateSelect}
              minDate={selectingDate === 'end' && checkIn ? checkIn : undefined}
            />
          </View>
        </View>

        {/* Travelers */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Travelers</Text>
          <View style={styles.guestRow}>
            <View style={styles.guestInfo}>
              <MaterialCommunityIcons name="account-group" size={24} color={COLORS.primary} />
              <Text style={styles.guestLabel}>Number of travelers</Text>
            </View>
            <View style={styles.guestControls}>
              <TouchableOpacity
                style={[styles.guestBtn, guests <= 1 && styles.guestBtnDisabled]}
                onPress={() => setGuests(Math.max(1, guests - 1))}
                disabled={guests <= 1}
              >
                <MaterialCommunityIcons name="minus" size={20} color={guests <= 1 ? COLORS.gray300 : COLORS.primary} />
              </TouchableOpacity>
              <Text style={styles.guestCount}>{guests}</Text>
              <TouchableOpacity
                style={[styles.guestBtn, guests >= 10 && styles.guestBtnDisabled]}
                onPress={() => setGuests(Math.min(10, guests + 1))}
                disabled={guests >= 10}
              >
                <MaterialCommunityIcons name="plus" size={20} color={guests >= 10 ? COLORS.gray300 : COLORS.primary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.nextButton, !canProceed && styles.nextButtonDisabled]}
          onPress={handleNext}
          disabled={!canProceed}
        >
          <Text style={styles.nextButtonText}>Select Accommodation</Text>
          <MaterialCommunityIcons name="arrow-right" size={20} color={theme.card} />
        </TouchableOpacity>
      </View>

      {/* Destination Picker Modal */}
      <Modal visible={showDestPicker} animationType="slide" transparent onRequestClose={() => setShowDestPicker(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowDestPicker(false)}>
                <MaterialCommunityIcons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Select Destination</Text>
              <View style={{ width: 24 }} />
            </View>

            <View style={[styles.searchContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <MaterialCommunityIcons name="magnify" size={20} color={theme.textSecondary} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search destinations..."
                placeholderTextColor={theme.textSecondary}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoFocus
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <MaterialCommunityIcons name="close-circle" size={18} color={theme.textSecondary} />
                </TouchableOpacity>
              )}
            </View>

            {loadingDest ? (
              <View style={{ padding: 40, alignItems: 'center' }}>
                <ActivityIndicator size="large" color={COLORS.primary} />
              </View>
            ) : (
              <FlatList
                data={filteredDestinations}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[
                      styles.destItem, { borderBottomColor: theme.border },
                      selectedDestination?.id === item.id && styles.destItemActive,
                    ]}
                    onPress={() => {
                      setSelectedDestination(item);
                      setShowDestPicker(false);
                      setSearchQuery('');
                    }}
                  >
                    <View style={styles.destItemIcon}>
                      <MaterialCommunityIcons name="map-marker" size={22} color={COLORS.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.destItemName}>{item.name}</Text>
                      <Text style={styles.destItemCountry}>{item.country}</Text>
                    </View>
                    {item.price_from && (
                      <Text style={styles.destItemPrice}>
                        From {item.currency || 'KES'} {item.price_from.toLocaleString()}
                      </Text>
                    )}
                    {item.rating && (
                      <View style={styles.destRating}>
                        <MaterialCommunityIcons name="star" size={14} color={COLORS.accent} />
                        <Text style={styles.destRatingText}>{item.rating}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                )}
                ListEmptyComponent={
                  <View style={{ padding: 32, alignItems: 'center' }}>
                    <MaterialCommunityIcons name="map-search" size={48} color={COLORS.gray300} />
                    <Text style={{ marginTop: 12, color: theme.background0 }}>No destinations found</Text>
                  </View>
                }
                contentContainerStyle={{ paddingBottom: 40 }}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.gray50, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },

  progressContainer: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white },
  progressTrack: { height: 4, backgroundColor: COLORS.gray100, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: COLORS.primary, borderRadius: 2 },
  progressLabel: { fontSize: 12, fontWeight: '600', color: COLORS.gray500, marginTop: 6, textAlign: 'right' },

  section: { backgroundColor: COLORS.white, paddingHorizontal: 16, paddingVertical: 16, marginTop: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.gray900, marginBottom: 12 },

  typeGrid: { flexDirection: 'row', gap: 10 },
  typeCard: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    gap: 6,
  },
  typeCardActive: { borderColor: COLORS.primary, backgroundColor: `${COLORS.primary}08` },
  typeLabel: { fontSize: 12, fontWeight: '600', color: COLORS.gray500 },
  typeLabelActive: { color: COLORS.primary, fontWeight: '700' },

  destinationSelector: {
    borderWidth: 2,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    overflow: 'hidden',
  },
  destSelected: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  destName: { fontSize: 15, fontWeight: '700', color: COLORS.gray900 },
  destCountry: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  destPlaceholder: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 },
  destPlaceholderText: { fontSize: 15, color: COLORS.gray400 },

  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateBox: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.white,
  },
  dateBoxActive: { borderColor: COLORS.primary, backgroundColor: `${COLORS.primary}05` },
  dateLabel: { fontSize: 11, fontWeight: '600', color: COLORS.gray500, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
  dateValue: { fontSize: 14, fontWeight: '600', color: COLORS.gray400 },
  dateValueSet: { color: COLORS.gray900 },

  nightsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 4,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: `${COLORS.primary}10`,
  },
  nightsText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },

  calendarContainer: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: COLORS.gray100 },

  guestRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  guestInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  guestLabel: { fontSize: 15, fontWeight: '600', color: COLORS.gray700 },
  guestControls: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  guestBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  guestBtnDisabled: { borderColor: COLORS.gray200 },
  guestCount: { fontSize: 20, fontWeight: '700', color: COLORS.gray900, minWidth: 24, textAlign: 'center' },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingBottom: Platform.OS === 'ios' ? 32 : 16,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    ...SHADOWS.medium,
  },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
  },
  nextButtonDisabled: { backgroundColor: COLORS.gray300 },
  nextButtonText: { fontSize: 16, fontWeight: '700', color: COLORS.white },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingTop: 20,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },

  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.gray50,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: COLORS.gray900 },

  destItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
    gap: 12,
  },
  destItemActive: { backgroundColor: `${COLORS.primary}08` },
  destItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  destItemName: { fontSize: 15, fontWeight: '600', color: COLORS.gray900 },
  destItemCountry: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  destItemPrice: { fontSize: 11, fontWeight: '600', color: COLORS.primary },
  destRating: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: 4 },
  destRatingText: { fontSize: 12, fontWeight: '600', color: COLORS.gray700 },
});
