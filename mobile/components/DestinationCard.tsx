import React, { useRef } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ImageSourcePropType,
  Animated,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../constants/colors';

interface DestinationCardProps {
  id: string;
  name: string;
  country: string;
  image: ImageSourcePropType | string;
  rating: number;
  reviewCount?: number;
  price: number;
  currency?: string;
  onPress: () => void;
  compact?: boolean;
}

export const DestinationCard: React.FC<DestinationCardProps> = ({
  id,
  name,
  country,
  image,
  rating,
  reviewCount = 0,
  price,
  currency = '$',
  onPress,
  compact = false,
}) => {
  const imageUrl =
    typeof image === 'string'
      ? { uri: image }
      : (image as ImageSourcePropType);

  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, { toValue: 0.97, useNativeDriver: true, tension: 300, friction: 10 }).start();
  };
  const handlePressOut = () => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 300, friction: 10 }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
    <TouchableOpacity
      style={[styles.card, compact && styles.compactCard]}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      activeOpacity={1}
      accessibilityLabel={`${name}, ${country}. ${currency}${price} per night. Rating ${rating.toFixed(1)}${reviewCount > 0 ? `, ${reviewCount} reviews` : ''}`}
      accessibilityRole="button"
    >
      <View style={styles.imageContainer}>
        <Image
          source={imageUrl}
          style={[styles.image, compact && styles.compactImage]}
        />
        <View style={styles.ratingBadge}>
          <MaterialCommunityIcons
            name="star"
            size={14}
            color={COLORS.accentDark}
          />
          <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
        </View>
      </View>

      <View style={[styles.content, compact && styles.compactContent]}>
        <Text style={[styles.name, compact && styles.compactName]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[styles.country, compact && styles.compactCountry]}>
          {country}
        </Text>

        <View style={styles.footer}>
          <Text style={[styles.price, compact && styles.compactPrice]}>
            {currency}{price}/night
          </Text>
          {!compact && reviewCount > 0 && (
            <Text style={styles.reviews}>({reviewCount} reviews)</Text>
          )}
        </View>
      </View>
    </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    overflow: 'hidden',
    marginHorizontal: 8,
    marginVertical: 8,
    ...SHADOWS.medium,
  },
  compactCard: {
    width: 160,
  },
  imageContainer: {
    position: 'relative',
    width: '100%',
  },
  image: {
    width: '100%',
    height: 200,
    backgroundColor: COLORS.gray200,
  },
  compactImage: {
    height: 120,
  },
  ratingBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: COLORS.white,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    ...SHADOWS.small,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accentDark,
  },
  content: {
    padding: 12,
  },
  compactContent: {
    padding: 10,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 4,
  },
  compactName: {
    fontSize: 14,
  },
  country: {
    fontSize: 13,
    color: COLORS.gray500,
    marginBottom: 8,
  },
  compactCountry: {
    fontSize: 12,
    marginBottom: 6,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  price: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  compactPrice: {
    fontSize: 13,
  },
  reviews: {
    fontSize: 11,
    color: COLORS.gray500,
  },
});
