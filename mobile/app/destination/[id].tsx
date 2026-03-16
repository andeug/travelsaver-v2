import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS, SHADOWS } from '../../constants/colors';

const mockDestinationDetails = {
  '1': {
    name: 'Bali Beach',
    country: 'Indonesia',
    image: 'https://images.unsplash.com/photo-1537225228614-b4fad34a0b19?w=600',
    rating: 4.8,
    reviewCount: 324,
    price: 120,
    description:
      'Discover the tropical paradise of Bali with its pristine beaches, lush rice terraces, and vibrant culture. Perfect for relaxation and adventure seekers alike.',
    safetyRating: 4.5,
    activities: ['Surfing', 'Diving', 'Yoga', 'Temple Tours', 'Hiking'],
    reviews: [
      {
        id: 1,
        author: 'Sarah M.',
        rating: 5,
        text: 'Absolutely stunning! The beaches are pristine and the people are so welcoming.',
      },
      {
        id: 2,
        author: 'John D.',
        rating: 4,
        text: 'Great destination for a relaxing vacation. Good food and amazing sunsets.',
      },
    ],
  },
};

export default function DestinationDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const [isFavorite, setIsFavorite] = useState(false);

  const destination = mockDestinationDetails[id as keyof typeof mockDestinationDetails] || {
    name: 'Unknown Destination',
    country: 'Unknown',
    image: 'https://via.placeholder.com/600',
    rating: 4.5,
    reviewCount: 100,
    price: 100,
    description: 'A wonderful destination to explore.',
    safetyRating: 4.5,
    activities: ['Activity 1', 'Activity 2'],
    reviews: [],
  };

  const handleBooking = () => {
    Alert.alert('Booking', `Booking ${destination.name}...`);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Hero Image */}
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: destination.image }}
            style={styles.heroImage}
          />
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={24}
              color={COLORS.white}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.favoriteButton}
            onPress={() => setIsFavorite(!isFavorite)}
          >
            <MaterialCommunityIcons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={24}
              color={isFavorite ? COLORS.error : COLORS.white}
            />
          </TouchableOpacity>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleSection}>
              <Text style={styles.name}>{destination.name}</Text>
              <View style={styles.locationRow}>
                <MaterialCommunityIcons
                  name="map-marker"
                  size={14}
                  color={COLORS.gray500}
                />
                <Text style={styles.country}>{destination.country}</Text>
              </View>
            </View>
            <View style={styles.ratingBox}>
              <MaterialCommunityIcons
                name="star"
                size={16}
                color={COLORS.accentDark}
              />
              <Text style={styles.rating}>{destination.rating}</Text>
              <Text style={styles.reviewText}>
                ({destination.reviewCount})
              </Text>
            </View>
          </View>

          {/* Key Stats */}
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <MaterialCommunityIcons
                name="shield-check"
                size={24}
                color={COLORS.primary}
              />
              <Text style={styles.statLabel}>Safety</Text>
              <Text style={styles.statValue}>{destination.safetyRating}</Text>
            </View>
            <View style={styles.statCard}>
              <MaterialCommunityIcons
                name="currency-usd"
                size={24}
                color={COLORS.success}
              />
              <Text style={styles.statLabel}>Price/Night</Text>
              <Text style={styles.statValue}>${destination.price}</Text>
            </View>
            <View style={styles.statCard}>
              <MaterialCommunityIcons
                name="weather-sunny"
                size={24}
                color={COLORS.warning}
              />
              <Text style={styles.statLabel}>Weather</Text>
              <Text style={styles.statValue}>25°C</Text>
            </View>
          </View>

          {/* Description */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>About</Text>
            <Text style={styles.description}>{destination.description}</Text>
          </View>

          {/* Activities */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Activities</Text>
            <View style={styles.activitiesContainer}>
              {destination.activities.map((activity, index) => (
                <View key={index} style={styles.activityTag}>
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={14}
                    color={COLORS.primary}
                  />
                  <Text style={styles.activityText}>{activity}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Reviews */}
          <View style={styles.section}>
            <View style={styles.reviewsHeader}>
              <Text style={styles.sectionTitle}>Reviews</Text>
              <TouchableOpacity>
                <Text style={styles.seeAllLink}>See all</Text>
              </TouchableOpacity>
            </View>

            {destination.reviews.map((review) => (
              <View key={review.id} style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <Text style={styles.reviewAuthor}>{review.author}</Text>
                  <View style={styles.reviewRating}>
                    {Array.from({ length: review.rating }).map((_, i) => (
                      <MaterialCommunityIcons
                        key={i}
                        name="star"
                        size={12}
                        color={COLORS.accentDark}
                      />
                    ))}
                  </View>
                </View>
                <Text style={styles.reviewText}>{review.text}</Text>
              </View>
            ))}
          </View>

          <View style={styles.spacer} />
        </View>
      </ScrollView>

      {/* Book Button */}
      <View style={styles.footer}>
        <LinearGradient
          colors={COLORS.gradientPrimary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.bookButton}
        >
          <TouchableOpacity
            onPress={handleBooking}
            style={styles.bookButtonContent}
          >
            <Text style={styles.bookButtonText}>Book Now</Text>
            <Text style={styles.bookPrice}>from ${destination.price}</Text>
          </TouchableOpacity>
        </LinearGradient>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  imageContainer: {
    position: 'relative',
    width: '100%',
    height: 300,
  },
  heroImage: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.gray200,
  },
  backButton: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.black}50`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  favoriteButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.black}50`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  titleSection: {
    flex: 1,
  },
  name: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  country: {
    fontSize: 14,
    color: COLORS.gray600,
    fontWeight: '500',
  },
  ratingBox: {
    backgroundColor: `${COLORS.accentDark}20`,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  rating: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.accentDark,
  },
  reviewText: {
    fontSize: 11,
    color: COLORS.gray600,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.gray50,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.gray600,
    fontWeight: '600',
    marginTop: 8,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 12,
  },
  reviewsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  seeAllLink: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '600',
  },
  description: {
    fontSize: 14,
    color: COLORS.gray700,
    lineHeight: 22,
  },
  activitiesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  activityTag: {
    backgroundColor: `${COLORS.primary}15`,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activityText: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
  },
  reviewCard: {
    backgroundColor: COLORS.gray50,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  reviewAuthor: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  reviewRating: {
    flexDirection: 'row',
    gap: 2,
  },
  spacer: {
    height: 100,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
  },
  bookButton: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  bookButtonContent: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
  bookPrice: {
    fontSize: 12,
    color: `${COLORS.white}80`,
    marginTop: 2,
  },
});
