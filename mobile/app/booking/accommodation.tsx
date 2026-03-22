import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { BookingsService, Hotel, RoomType } from '../../services/bookings';
import { useTheme } from '../../contexts/ThemeContext';

const STAR_FILTERS = [0, 3, 4, 5]; // 0 = all

const AMENITY_ICONS: Record<string, string> = {
  WiFi: 'wifi',
  Pool: 'pool',
  Spa: 'spa-outline',
  Restaurant: 'silverware-fork-knife',
  Bar: 'glass-cocktail',
  Gym: 'dumbbell',
  Parking: 'parking',
  'Game Drives': 'jeep',
  'Butler Service': 'room-service-outline',
};

export default function AccommodationScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    destination_id: string;
    destination_name: string;
    check_in: string;
    check_out: string;
    guests: string;
    booking_type: string;
    nights: string;
  }>();

  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [starFilter, setStarFilter] = useState(0);
  const [selectedHotel, setSelectedHotel] = useState<Hotel | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<RoomType | null>(null);
  const [expandedHotel, setExpandedHotel] = useState<string | null>(null);

  const nights = parseInt(params.nights || '1');
  const guests = parseInt(params.guests || '1');

  useEffect(() => {
    loadHotels();
  }, []);

  const loadHotels = async () => {
    setLoading(true);
    try {
      const result = await BookingsService.getHotels(
        params.destination_id,
        params.check_in,
        params.check_out,
        guests
      );
      setHotels(result);
    } catch (e) {
      console.error('Failed to load hotels:', e);
    } finally {
      setLoading(false);
    }
  };

  const filteredHotels = starFilter === 0
    ? hotels
    : hotels.filter((h) => h.star_rating >= starFilter);

  const handleSelectRoom = (hotel: Hotel, room: RoomType) => {
    setSelectedHotel(hotel);
    setSelectedRoom(room);
  };

  const handleNext = () => {
    if (!selectedHotel || !selectedRoom) return;

    router.push({
      pathname: '/booking/review',
      params: {
        ...params,
        hotel_id: selectedHotel.id,
        hotel_name: selectedHotel.name,
        hotel_star_rating: String(selectedHotel.star_rating),
        hotel_address: selectedHotel.address,
        room_type_id: selectedRoom.id,
        room_type_name: selectedRoom.name,
        price_per_night: String(selectedRoom.price_per_night),
        hotel_amenities: Array.isArray(selectedHotel.amenities) ? selectedHotel.amenities.join(',') : (selectedHotel.amenities || ''),
      },
    });
  };

  const renderStars = (count: number) => {
    return (
      <View style={styles.starsRow}>
        {Array.from({ length: 5 }).map((_, i) => (
          <MaterialCommunityIcons
            key={i}
            name={i < count ? 'star' : 'star-outline'}
            size={14}
            color={i < count ? COLORS.accent : COLORS.gray300}
          />
        ))}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 12, color: COLORS.gray500 }}>Finding best stays...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.gray700} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Accommodation</Text>
          <Text style={styles.headerSubtitle}>{params.destination_name}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress */}
      <View style={[styles.progressContainer, { backgroundColor: theme.card }]}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: '50%' }]} />
        </View>
        <Text style={styles.progressLabel}>Step 2 of 4</Text>
      </View>

      {/* Star Filter */}
      <View style={[styles.filterRow, { backgroundColor: theme.card }]}>
        <Text style={styles.filterLabel}>Filter by rating</Text>
        <View style={styles.filterChips}>
          {STAR_FILTERS.map((star) => (
            <TouchableOpacity
              key={star}
              style={[styles.filterChip, starFilter === star && styles.filterChipActive]}
              onPress={() => setStarFilter(star)}
            >
              {star === 0 ? (
                <Text style={[styles.filterChipText, starFilter === 0 && styles.filterChipTextActive]}>All</Text>
              ) : (
                <View style={styles.filterChipContent}>
                  <Text style={[styles.filterChipText, starFilter === star && styles.filterChipTextActive]}>{star}+</Text>
                  <MaterialCommunityIcons name="star" size={12} color={starFilter === star ? COLORS.white : COLORS.accent} />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Trip info bar */}
      <View style={styles.tripInfo}>
        <View style={styles.tripInfoItem}>
          <MaterialCommunityIcons name="calendar-range" size={16} color={COLORS.primary} />
          <Text style={styles.tripInfoText}>{nights} night{nights > 1 ? 's' : ''}</Text>
        </View>
        <View style={styles.tripInfoDivider} />
        <View style={styles.tripInfoItem}>
          <MaterialCommunityIcons name="account-multiple" size={16} color={COLORS.primary} />
          <Text style={styles.tripInfoText}>{guests} guest{guests > 1 ? 's' : ''}</Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        {filteredHotels.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="office-building-outline" size={48} color={COLORS.gray300} />
            <Text style={styles.emptyText}>
              {hotels.length === 0
                ? 'No hotels available for this destination'
                : 'No hotels match your criteria'}
            </Text>
            {starFilter !== 0 && (
              <TouchableOpacity onPress={() => setStarFilter(0)}>
                <Text style={styles.clearFilter}>Clear filters</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          filteredHotels.map((hotel) => {
            const isExpanded = expandedHotel === hotel.id;
            const isSelected = selectedHotel?.id === hotel.id;

            return (
              <View key={hotel.id} style={[styles.hotelCard, isSelected && styles.hotelCardSelected]}>
                {/* Hotel Header */}
                <TouchableOpacity
                  style={styles.hotelHeader}
                  onPress={() => setExpandedHotel(isExpanded ? null : hotel.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.hotelIconContainer}>
                    <MaterialCommunityIcons name="office-building" size={28} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.hotelName}>{hotel.name}</Text>
                    <View style={styles.hotelMeta}>
                      {renderStars(hotel.star_rating)}
                      {hotel.rating && (
                        <View style={styles.ratingBadge}>
                          <Text style={styles.ratingText}>{hotel.rating}</Text>
                        </View>
                      )}
                      {hotel.reviews_count && (
                        <Text style={styles.reviewCount}>({hotel.reviews_count})</Text>
                      )}
                    </View>
                    <Text style={styles.hotelAddress}>
                      <MaterialCommunityIcons name="map-marker-outline" size={12} color={COLORS.gray400} /> {hotel.address}
                    </Text>
                  </View>
                  <View style={styles.hotelPriceCol}>
                    <Text style={styles.hotelPriceFrom}>from</Text>
                    <Text style={styles.hotelPrice}>KES {hotel.price_per_night.toLocaleString()}</Text>
                    <Text style={styles.hotelPriceUnit}>/night</Text>
                  </View>
                </TouchableOpacity>

                {/* Amenities */}
                <View style={styles.amenitiesRow}>
                  {(Array.isArray(hotel.amenities) ? hotel.amenities : (typeof hotel.amenities === 'string' ? hotel.amenities.split(',').map((s: string) => s.trim()) : [])).slice(0, 5).map((amenity: string) => (
                    <View key={amenity} style={styles.amenityChip}>
                      <MaterialCommunityIcons
                        name={(AMENITY_ICONS[amenity] || 'check-circle-outline') as any}
                        size={12}
                        color={COLORS.primary}
                      />
                      <Text style={styles.amenityText}>{amenity}</Text>
                    </View>
                  ))}
                  {Array.isArray(hotel.amenities) && hotel.amenities.length > 5 && (
                    <View style={styles.amenityChip}>
                      <Text style={styles.amenityText}>+{hotel.amenities.length - 5} more</Text>
                    </View>
                  )}
                </View>

                {/* Expandable Room Types */}
                {isExpanded && (
                  <View style={[styles.roomsSection, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
                    <Text style={styles.roomsSectionTitle}>Select Room Type</Text>
                    {hotel.room_types
                      .filter((r) => r.max_guests >= guests)
                      .map((room) => {
                        const isRoomSelected = selectedRoom?.id === room.id && selectedHotel?.id === hotel.id;
                        return (
                          <TouchableOpacity
                            key={room.id}
                            style={[styles.roomCard, { backgroundColor: theme.card }, isRoomSelected && styles.roomCardSelected]}
                            onPress={() => handleSelectRoom(hotel, room)}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={styles.roomName}>{room.name}</Text>
                              <Text style={styles.roomGuests}>Up to {room.max_guests} guest{room.max_guests > 1 ? 's' : ''}</Text>
                              {room.description && <Text style={styles.roomDesc}>{room.description}</Text>}
                            </View>
                            <View style={styles.roomPriceCol}>
                              <Text style={styles.roomPrice}>KES {room.price_per_night.toLocaleString()}</Text>
                              <Text style={styles.roomPriceTotal}>
                                KES {(room.price_per_night * nights).toLocaleString()} total
                              </Text>
                            </View>
                            <View style={[styles.radio, isRoomSelected && styles.radioActive]}>
                              {isRoomSelected && <View style={styles.radioDot} />}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    {hotel.room_types.filter((r) => r.max_guests >= guests).length === 0 && (
                      <Text style={styles.noRoomsText}>No rooms available for {guests} guest{guests > 1 ? 's' : ''}</Text>
                    )}
                  </View>
                )}

                {/* Expand/collapse button */}
                <TouchableOpacity
                  style={styles.expandBtn}
                  onPress={() => setExpandedHotel(isExpanded ? null : hotel.id)}
                >
                  <Text style={styles.expandBtnText}>{isExpanded ? 'Collapse' : 'View Rooms'}</Text>
                  <MaterialCommunityIcons
                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={COLORS.primary}
                  />
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        {selectedHotel && selectedRoom && (
          <View style={[styles.selectionSummary]}>
            <Text style={styles.selectionText} numberOfLines={1}>
              {selectedHotel.name} - {selectedRoom.name}
            </Text>
            <Text style={styles.selectionPrice}>
              KES {(selectedRoom.price_per_night * nights).toLocaleString()}
            </Text>
          </View>
        )}
        <TouchableOpacity
          style={[styles.nextButton, (!selectedHotel || !selectedRoom) && styles.nextButtonDisabled]}
          onPress={handleNext}
          disabled={!selectedHotel || !selectedRoom}
        >
          <Text style={styles.nextButtonText}>Review Booking</Text>
          <MaterialCommunityIcons name="arrow-right" size={20} color={COLORS.white} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.gray50, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },
  headerSubtitle: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },

  progressContainer: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white },
  progressTrack: { height: 4, backgroundColor: COLORS.gray100, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: COLORS.primary, borderRadius: 2 },
  progressLabel: { fontSize: 12, fontWeight: '600', color: COLORS.gray500, marginTop: 6, textAlign: 'right' },

  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.white,
    marginTop: 8,
  },
  filterLabel: { fontSize: 13, fontWeight: '600', color: COLORS.gray600 },
  filterChips: { flexDirection: 'row', gap: 6 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: COLORS.gray100,
  },
  filterChipActive: { backgroundColor: COLORS.primary },
  filterChipContent: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  filterChipText: { fontSize: 12, fontWeight: '600', color: COLORS.gray600 },
  filterChipTextActive: { color: COLORS.white },

  tripInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    backgroundColor: `${COLORS.primary}08`,
    gap: 16,
  },
  tripInfoItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tripInfoText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  tripInfoDivider: { width: 1, height: 16, backgroundColor: COLORS.gray200 },

  emptyState: { padding: 48, alignItems: 'center' },
  emptyText: { marginTop: 12, fontSize: 14, color: COLORS.gray500 },
  clearFilter: { marginTop: 8, fontSize: 14, fontWeight: '600', color: COLORS.primary },

  hotelCard: {
    backgroundColor: COLORS.white,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.gray100,
    overflow: 'hidden',
  },
  hotelCardSelected: { borderColor: COLORS.primary },

  hotelHeader: { flexDirection: 'row', padding: 16, gap: 12, alignItems: 'flex-start' },
  hotelIconContainer: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hotelName: { fontSize: 16, fontWeight: '700', color: COLORS.gray900, marginBottom: 4 },
  hotelMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  starsRow: { flexDirection: 'row', gap: 1 },
  ratingBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  ratingText: { fontSize: 11, fontWeight: '700', color: COLORS.white },
  reviewCount: { fontSize: 11, color: COLORS.gray400 },
  hotelAddress: { fontSize: 12, color: COLORS.gray500 },
  hotelPriceCol: { alignItems: 'flex-end' },
  hotelPriceFrom: { fontSize: 10, color: COLORS.gray400, textTransform: 'uppercase' },
  hotelPrice: { fontSize: 16, fontWeight: '700', color: COLORS.primary },
  hotelPriceUnit: { fontSize: 10, color: COLORS.gray400 },

  amenitiesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 6,
  },
  amenityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: `${COLORS.primary}08`,
  },
  amenityText: { fontSize: 11, color: COLORS.primary, fontWeight: '500' },

  roomsSection: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    backgroundColor: COLORS.gray50,
  },
  roomsSectionTitle: { fontSize: 14, fontWeight: '700', color: COLORS.gray900, marginBottom: 10 },
  roomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.white,
    marginBottom: 8,
    gap: 12,
  },
  roomCardSelected: { borderColor: COLORS.primary, backgroundColor: `${COLORS.primary}05` },
  roomName: { fontSize: 14, fontWeight: '700', color: COLORS.gray900 },
  roomGuests: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  roomDesc: { fontSize: 11, color: COLORS.gray400, marginTop: 2 },
  roomPriceCol: { alignItems: 'flex-end' },
  roomPrice: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  roomPriceTotal: { fontSize: 10, color: COLORS.gray400, marginTop: 2 },
  noRoomsText: { fontSize: 13, color: COLORS.gray500, textAlign: 'center', padding: 12 },

  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.gray300,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioActive: { borderColor: COLORS.primary },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.primary },

  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
  },
  expandBtnText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },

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
    ...SHADOWS.medium,
  },
  selectionSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  selectionText: { fontSize: 13, fontWeight: '600', color: COLORS.gray700, flex: 1 },
  selectionPrice: { fontSize: 15, fontWeight: '700', color: COLORS.primary },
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
});
