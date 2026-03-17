import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ImageSourcePropType,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../constants/colors';

interface BookingCardProps {
  id: string;
  destinationName: string;
  location: string;
  checkIn: Date | string;
  checkOut: Date | string;
  image?: ImageSourcePropType | string;
  status: 'confirmed' | 'pending' | 'cancelled';
  totalPrice: number;
  onPress: () => void;
}

export const BookingCard: React.FC<BookingCardProps> = ({
  id,
  destinationName,
  location,
  checkIn,
  checkOut,
  image,
  status,
  totalPrice,
  onPress,
}) => {
  const imageUrl = image
    ? typeof image === 'string'
      ? { uri: image }
      : (image as ImageSourcePropType)
    : require('../assets/placeholder.png');

  const checkInDate =
    typeof checkIn === 'string' ? new Date(checkIn) : checkIn;
  const checkOutDate =
    typeof checkOut === 'string' ? new Date(checkOut) : checkOut;

  const formattedCheckIn = checkInDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const formattedCheckOut = checkOutDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  const statusColor =
    status === 'confirmed'
      ? COLORS.success
      : status === 'pending'
        ? COLORS.warning
        : COLORS.error;

  const statusText = status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityLabel={`Booking: ${destinationName} in ${location}. ${formattedCheckIn} to ${formattedCheckOut}. Status: ${statusText}. Price: $${totalPrice}`}
      accessibilityRole="button"
    >
      <View style={styles.imageContainer}>
        <Image source={imageUrl} style={styles.image} />
        <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
          <Text style={styles.statusText}>{statusText}</Text>
        </View>
      </View>

      <View style={styles.content}>
        <Text style={styles.destination}>{destinationName}</Text>
        <View style={styles.locationRow}>
          <MaterialCommunityIcons
            name="map-marker"
            size={14}
            color={COLORS.gray500}
          />
          <Text style={styles.location}>{location}</Text>
        </View>

        <View style={styles.dateRow}>
          <MaterialCommunityIcons
            name="calendar"
            size={14}
            color={COLORS.gray500}
          />
          <Text style={styles.dateText}>
            {formattedCheckIn} - {formattedCheckOut}
          </Text>
        </View>

        <View style={styles.footer}>
          <Text style={styles.price}>${totalPrice}</Text>
          <MaterialCommunityIcons
            name="chevron-right"
            size={20}
            color={COLORS.gray400}
          />
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    overflow: 'hidden',
    marginHorizontal: 16,
    marginVertical: 8,
    ...SHADOWS.medium,
  },
  imageContainer: {
    position: 'relative',
    width: '100%',
    height: 180,
  },
  image: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.gray200,
  },
  statusBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  content: {
    padding: 16,
  },
  destination: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 6,
  },
  location: {
    fontSize: 13,
    color: COLORS.gray600,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 6,
  },
  dateText: {
    fontSize: 13,
    color: COLORS.gray600,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  price: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
