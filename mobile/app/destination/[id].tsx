import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  RefreshControl,
  Dimensions,
  FlatList,
  TextInput,
  ActivityIndicator,
  Share,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import {
  DestinationsService,
  Destination,
  Review,
} from '../../services/destinations';
import { useAuth } from '../../contexts/AuthContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ── Loading Skeleton ──────────────────────────────────────────────────────

function SkeletonBlock({ width, height, style }: { width: number | string; height: number; style?: any }) {
  return (
    <View
      style={[
        {
          width: width as any,
          height,
          backgroundColor: COLORS.gray200,
          borderRadius: 8,
        },
        style,
      ]}
    />
  );
}

function LoadingSkeleton() {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <SkeletonBlock width="100%" height={300} style={{ borderRadius: 0 }} />
        <View style={styles.content}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 }}>
            <View style={{ flex: 1 }}>
              <SkeletonBlock width="70%" height={28} style={{ marginBottom: 10 }} />
              <SkeletonBlock width="40%" height={16} style={{}} />
            </View>
            <SkeletonBlock width={60} height={50} style={{}} />
          </View>
          <View style={{ flexDirection: 'row', gap: 12, marginBottom: 20 }}>
            <SkeletonBlock width="30%" height={80} style={{ borderRadius: 12 }} />
            <SkeletonBlock width="30%" height={80} style={{ borderRadius: 12 }} />
            <SkeletonBlock width="30%" height={80} style={{ borderRadius: 12 }} />
          </View>
          <SkeletonBlock width="100%" height={16} style={{ marginBottom: 8 }} />
          <SkeletonBlock width="100%" height={16} style={{ marginBottom: 8 }} />
          <SkeletonBlock width="80%" height={16} style={{ marginBottom: 24 }} />
          <SkeletonBlock width="50%" height={20} style={{ marginBottom: 12 }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <SkeletonBlock width={80} height={32} style={{ borderRadius: 20 }} />
            <SkeletonBlock width={100} height={32} style={{ borderRadius: 20 }} />
            <SkeletonBlock width={70} height={32} style={{ borderRadius: 20 }} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Error State ───────────────────────────────────────────────────────────

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.errorContainer}>
        <TouchableOpacity style={styles.errorBackButton} onPress={() => router.back()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.gray700} />
        </TouchableOpacity>
        <MaterialCommunityIcons name="alert-circle-outline" size={64} color={COLORS.gray400} />
        <Text style={styles.errorTitle}>Something went wrong</Text>
        <Text style={styles.errorMessage}>{message}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
          <MaterialCommunityIcons name="refresh" size={20} color={COLORS.white} />
          <Text style={styles.retryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// ── Star Rating Input ─────────────────────────────────────────────────────

function StarRatingInput({
  rating,
  onRatingChange,
  size = 28,
}: {
  rating: number;
  onRatingChange: (r: number) => void;
  size?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity key={star} onPress={() => onRatingChange(star)}>
          <MaterialCommunityIcons
            name={star <= rating ? 'star' : 'star-outline'}
            size={size}
            color={star <= rating ? COLORS.accentDark : COLORS.gray300}
          />
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────

export default function DestinationDetailScreen() {
  const router = useRouter();
  const { id, showReview } = useLocalSearchParams<{ id: string; showReview?: string }>();
  const { isSignedIn } = useAuth();
  const scrollViewRef = useRef<ScrollView>(null);
  const reviewSectionY = useRef<number>(0);

  const [destination, setDestination] = useState<Destination | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favoriteLoading, setFavoriteLoading] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // Review form state
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewContent, setReviewContent] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const galleryRef = useRef<FlatList>(null);

  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      const [destData, reviewsData] = await Promise.all([
        DestinationsService.get(id),
        DestinationsService.getReviews(id).catch(() => []),
      ]);
      setDestination(destData);
      setReviews(Array.isArray(reviewsData) ? reviewsData : []);

      // Check wishlist status
      if (isSignedIn) {
        try {
          const wishlist = await DestinationsService.getWishlist();
          setIsFavorite(wishlist.some((w) => w.destination_id === id));
        } catch {
          // Silently fail - wishlist status is non-critical
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load destination');
    } finally {
      setLoading(false);
    }
  }, [id, isSignedIn]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto-open review form and scroll when navigated with showReview=true
  useEffect(() => {
    if (showReview === 'true' && !loading && destination) {
      setShowReviewForm(true);
      // Give the review form time to render then scroll to it
      setTimeout(() => {
        if (reviewSectionY.current > 0) {
          scrollViewRef.current?.scrollTo({ y: reviewSectionY.current - 80, animated: true });
        }
      }, 400);
    }
  }, [showReview, loading, destination]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  }, [fetchData]);

  const handleToggleFavorite = async () => {
    if (!isSignedIn) {
      Alert.alert('Sign In Required', 'Please sign in to add destinations to your wishlist.');
      return;
    }
    if (!id || favoriteLoading) return;

    setFavoriteLoading(true);
    try {
      if (isFavorite) {
        await DestinationsService.removeFromWishlist(id);
        setIsFavorite(false);
      } else {
        await DestinationsService.addToWishlist(id);
        setIsFavorite(true);
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update wishlist');
    } finally {
      setFavoriteLoading(false);
    }
  };

  const handleShare = async () => {
    if (!destination) return;
    try {
      await Share.share({
        title: destination.name,
        message: `Check out ${destination.name}, ${destination.country} on TravelSaver! ${destination.short_description || destination.description?.slice(0, 100)}`,
        ...(Platform.OS === 'ios' ? { url: `travelsaver://destination/${id}` } : {}),
      });
    } catch {
      // User cancelled share
    }
  };

  const handleBooking = () => {
    if (!isSignedIn) {
      Alert.alert('Sign In Required', 'Please sign in to book a destination.');
      return;
    }
    router.push({
      pathname: '/booking',
      params: { destinationId: id },
    });
  };

  const handleSubmitReview = async () => {
    if (!isSignedIn) {
      Alert.alert('Sign In Required', 'Please sign in to write a review.');
      return;
    }
    if (reviewRating === 0) {
      Alert.alert('Rating Required', 'Please select a star rating.');
      return;
    }
    if (!id) return;

    setSubmittingReview(true);
    try {
      await DestinationsService.submitReview(
        id,
        reviewRating,
        reviewTitle || undefined,
        reviewContent || undefined
      );
      Alert.alert('Review Submitted', 'Your review has been submitted and is pending approval.');
      setShowReviewForm(false);
      setReviewRating(0);
      setReviewTitle('');
      setReviewContent('');
      // Refresh reviews
      const updatedReviews = await DestinationsService.getReviews(id).catch(() => []);
      setReviews(Array.isArray(updatedReviews) ? updatedReviews : []);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────

  if (loading) return <LoadingSkeleton />;
  if (error || !destination) {
    return <ErrorState message={error || 'Destination not found'} onRetry={fetchData} />;
  }

  const images = destination.images && destination.images.length > 0
    ? destination.images.map((img) => img.url)
    : destination.gallery && destination.gallery.length > 0
      ? destination.gallery
      : destination.image_url
        ? [destination.image_url]
        : ['https://via.placeholder.com/600x300?text=No+Image'];

  const activitiesList = destination.activities
    ? (Array.isArray(destination.activities)
        ? destination.activities
        : typeof destination.activities === 'string'
          ? destination.activities.split(',').map((a: string) => a.trim()).filter(Boolean)
          : [])
    : [];

  const tagsList: string[] = destination.tags
    ? (typeof destination.tags === 'string'
        ? destination.tags.split(',').map((t: string) => t.trim()).filter(Boolean)
        : Array.isArray(destination.tags)
          ? destination.tags
          : [])
    : [];

  const price = destination.price_from || destination.average_cost || 0;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Image Gallery */}
        <View style={styles.imageContainer}>
          <FlatList
            ref={galleryRef}
            data={images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(_, index) => `img-${index}`}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
              setActiveImageIndex(idx);
            }}
            renderItem={({ item }) => (
              <Image
                source={{ uri: item }}
                style={styles.heroImage}
                resizeMode="cover"
              />
            )}
          />

          {/* Image indicator dots */}
          {images.length > 1 && (
            <View style={styles.imageDots}>
              {images.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    idx === activeImageIndex && styles.dotActive,
                  ]}
                />
              ))}
            </View>
          )}

          {/* Back button */}
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.white} />
          </TouchableOpacity>

          {/* Top right actions */}
          <View style={styles.topRightActions}>
            <TouchableOpacity style={styles.actionCircle} onPress={handleShare}>
              <MaterialCommunityIcons name="share-variant" size={20} color={COLORS.white} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionCircle}
              onPress={handleToggleFavorite}
              disabled={favoriteLoading}
            >
              {favoriteLoading ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <MaterialCommunityIcons
                  name={isFavorite ? 'heart' : 'heart-outline'}
                  size={20}
                  color={isFavorite ? COLORS.error : COLORS.white}
                />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleSection}>
              <Text style={styles.name}>{destination.name}</Text>
              <View style={styles.locationRow}>
                <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.gray500} />
                <Text style={styles.country}>
                  {destination.country}
                  {destination.continent ? `, ${destination.continent}` : ''}
                </Text>
              </View>
            </View>
            <View style={styles.ratingBox}>
              <MaterialCommunityIcons name="star" size={16} color={COLORS.accentDark} />
              <Text style={styles.rating}>{(destination.rating || 0).toFixed(1)}</Text>
              <Text style={styles.reviewCountText}>
                ({destination.review_count || 0})
              </Text>
            </View>
          </View>

          {/* Key Stats */}
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <MaterialCommunityIcons name="shield-check" size={24} color={COLORS.primary} />
              <Text style={styles.statLabel}>Safety</Text>
              <Text style={styles.statValue}>
                {(destination.safety_score || 0).toFixed(1)}/5
              </Text>
            </View>
            <View style={styles.statCard}>
              <MaterialCommunityIcons name="cash" size={24} color={COLORS.success} />
              <Text style={styles.statLabel}>From</Text>
              <Text style={styles.statValue}>
                {destination.currency || 'USD'} {price.toLocaleString()}
              </Text>
            </View>
            <View style={styles.statCard}>
              <MaterialCommunityIcons name="weather-sunny" size={24} color={COLORS.warning} />
              <Text style={styles.statLabel}>Climate</Text>
              <Text style={styles.statValue}>{destination.climate || 'Varies'}</Text>
            </View>
          </View>

          {/* Visa Info Badge */}
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.visaBadge,
                {
                  backgroundColor: destination.visa_required
                    ? `${COLORS.warning}20`
                    : `${COLORS.success}20`,
                },
              ]}
            >
              <MaterialCommunityIcons
                name={destination.visa_required ? 'passport' : 'check-decagram'}
                size={16}
                color={destination.visa_required ? COLORS.warning : COLORS.success}
              />
              <Text
                style={[
                  styles.visaBadgeText,
                  {
                    color: destination.visa_required ? COLORS.warning : COLORS.success,
                  },
                ]}
              >
                {destination.visa_required ? 'Visa Required' : 'Visa Free'}
              </Text>
            </View>

            {destination.best_season && (
              <View style={[styles.visaBadge, { backgroundColor: `${COLORS.info}20` }]}>
                <MaterialCommunityIcons name="calendar-star" size={16} color={COLORS.info} />
                <Text style={[styles.visaBadgeText, { color: COLORS.info }]}>
                  Best: {destination.best_season}
                </Text>
              </View>
            )}
          </View>

          {/* Visa Details */}
          {destination.visa_required && destination.visa_info && (
            <View style={styles.infoBox}>
              <MaterialCommunityIcons name="information-outline" size={18} color={COLORS.primary} />
              <Text style={styles.infoBoxText}>{destination.visa_info}</Text>
            </View>
          )}

          {/* Description */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>About</Text>
            <Text style={styles.description}>{destination.description}</Text>
          </View>

          {/* Weather / Timezone / Language Info */}
          {(destination.timezone_name || destination.language || destination.local_currency) && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Travel Info</Text>
              <View style={styles.travelInfoGrid}>
                {destination.timezone_name && (
                  <View style={styles.travelInfoItem}>
                    <MaterialCommunityIcons name="clock-outline" size={18} color={COLORS.gray600} />
                    <Text style={styles.travelInfoLabel}>Timezone</Text>
                    <Text style={styles.travelInfoValue}>{destination.timezone_name}</Text>
                  </View>
                )}
                {destination.language && (
                  <View style={styles.travelInfoItem}>
                    <MaterialCommunityIcons name="translate" size={18} color={COLORS.gray600} />
                    <Text style={styles.travelInfoLabel}>Language</Text>
                    <Text style={styles.travelInfoValue}>{destination.language}</Text>
                  </View>
                )}
                {destination.local_currency && (
                  <View style={styles.travelInfoItem}>
                    <MaterialCommunityIcons name="currency-usd" size={18} color={COLORS.gray600} />
                    <Text style={styles.travelInfoLabel}>Currency</Text>
                    <Text style={styles.travelInfoValue}>{destination.local_currency}</Text>
                  </View>
                )}
                {destination.airport_code && (
                  <View style={styles.travelInfoItem}>
                    <MaterialCommunityIcons name="airplane" size={18} color={COLORS.gray600} />
                    <Text style={styles.travelInfoLabel}>Airport</Text>
                    <Text style={styles.travelInfoValue}>{destination.airport_code}</Text>
                  </View>
                )}
                {destination.avg_daily_cost != null && destination.avg_daily_cost > 0 && (
                  <View style={styles.travelInfoItem}>
                    <MaterialCommunityIcons name="wallet-outline" size={18} color={COLORS.gray600} />
                    <Text style={styles.travelInfoLabel}>Daily Cost</Text>
                    <Text style={styles.travelInfoValue}>
                      ~{destination.currency || 'USD'} {destination.avg_daily_cost.toLocaleString()}
                    </Text>
                  </View>
                )}
                {destination.local_emergency_number && (
                  <View style={styles.travelInfoItem}>
                    <MaterialCommunityIcons name="phone-alert" size={18} color={COLORS.gray600} />
                    <Text style={styles.travelInfoLabel}>Emergency</Text>
                    <Text style={styles.travelInfoValue}>{destination.local_emergency_number}</Text>
                  </View>
                )}
              </View>
            </View>
          )}

          {/* Health Advisory */}
          {destination.health_advisory && (
            <View style={styles.infoBox}>
              <MaterialCommunityIcons name="hospital-box-outline" size={18} color={COLORS.warning} />
              <Text style={styles.infoBoxText}>{destination.health_advisory}</Text>
            </View>
          )}

          {/* Activities */}
          {activitiesList.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Activities</Text>
              <View style={styles.activitiesContainer}>
                {activitiesList.map((activity, index) => (
                  <View key={index} style={styles.activityTag}>
                    <MaterialCommunityIcons name="check-circle" size={14} color={COLORS.primary} />
                    <Text style={styles.activityText}>{activity}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Tags */}
          {tagsList.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Tags</Text>
              <View style={styles.activitiesContainer}>
                {tagsList.map((tag, index) => (
                  <View key={index} style={styles.tagChip}>
                    <Text style={styles.tagText}>#{tag}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Reviews */}
          <View
            style={styles.section}
            onLayout={(e) => {
              reviewSectionY.current = e.nativeEvent.layout.y;
            }}
          >
            <View style={styles.reviewsHeader}>
              <Text style={styles.sectionTitle}>
                Reviews ({destination.review_count || 0})
              </Text>
              <TouchableOpacity onPress={() => setShowReviewForm(!showReviewForm)}>
                <Text style={styles.seeAllLink}>
                  {showReviewForm ? 'Cancel' : 'Write a Review'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Write Review Form */}
            {showReviewForm && (
              <View style={styles.reviewForm}>
                <Text style={styles.reviewFormLabel}>Your Rating</Text>
                <StarRatingInput rating={reviewRating} onRatingChange={setReviewRating} />

                <Text style={[styles.reviewFormLabel, { marginTop: 12 }]}>Title (optional)</Text>
                <TextInput
                  style={styles.reviewInput}
                  placeholder="Brief summary..."
                  placeholderTextColor={COLORS.gray400}
                  value={reviewTitle}
                  onChangeText={setReviewTitle}
                  maxLength={200}
                />

                <Text style={[styles.reviewFormLabel, { marginTop: 12 }]}>Your Review (optional)</Text>
                <TextInput
                  style={[styles.reviewInput, styles.reviewTextArea]}
                  placeholder="Share your experience..."
                  placeholderTextColor={COLORS.gray400}
                  value={reviewContent}
                  onChangeText={setReviewContent}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />

                <TouchableOpacity
                  style={[
                    styles.submitReviewButton,
                    (submittingReview || reviewRating === 0) && { opacity: 0.6 },
                  ]}
                  onPress={handleSubmitReview}
                  disabled={submittingReview || reviewRating === 0}
                >
                  {submittingReview ? (
                    <ActivityIndicator size="small" color={COLORS.white} />
                  ) : (
                    <Text style={styles.submitReviewText}>Submit Review</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* Reviews List */}
            {reviews.length === 0 ? (
              <View style={styles.emptyReviews}>
                <MaterialCommunityIcons name="message-text-outline" size={40} color={COLORS.gray300} />
                <Text style={styles.emptyReviewsText}>No reviews yet. Be the first!</Text>
              </View>
            ) : (
              reviews.map((review) => (
                <View key={review.id} style={styles.reviewCard}>
                  <View style={styles.reviewCardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reviewAuthor}>
                        {review.user_name || 'Traveler'}
                      </Text>
                      {review.title && (
                        <Text style={styles.reviewTitle}>{review.title}</Text>
                      )}
                    </View>
                    <View style={styles.reviewRating}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <MaterialCommunityIcons
                          key={i}
                          name={i < Math.round(review.rating) ? 'star' : 'star-outline'}
                          size={12}
                          color={i < Math.round(review.rating) ? COLORS.accentDark : COLORS.gray300}
                        />
                      ))}
                    </View>
                  </View>
                  {review.content && (
                    <Text style={styles.reviewContent}>{review.content}</Text>
                  )}
                  <Text style={styles.reviewDate}>
                    {new Date(review.created_at).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={styles.spacer} />
        </View>
      </ScrollView>

      {/* Book Button */}
      <View style={styles.footer}>
        <View style={styles.footerContent}>
          <View>
            <Text style={styles.footerPrice}>
              {destination.currency || 'USD'} {price.toLocaleString()}
            </Text>
            <Text style={styles.footerPriceLabel}>starting from</Text>
          </View>
          <TouchableOpacity onPress={handleBooking} style={styles.bookButton}>
            <Text style={styles.bookButtonText}>Book Now</Text>
            <MaterialCommunityIcons name="arrow-right" size={18} color={COLORS.white} />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  // Image Gallery
  imageContainer: {
    position: 'relative',
    width: '100%',
    height: 300,
  },
  heroImage: {
    width: SCREEN_WIDTH,
    height: 300,
    backgroundColor: COLORS.gray200,
  },
  imageDots: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: `${COLORS.white}60`,
  },
  dotActive: {
    backgroundColor: COLORS.white,
    width: 20,
  },
  backButton: {
    position: 'absolute',
    top: 50,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.black}50`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topRightActions: {
    position: 'absolute',
    top: 50,
    right: 16,
    flexDirection: 'row',
    gap: 10,
  },
  actionCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.black}50`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Content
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
    marginRight: 12,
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
  reviewCountText: {
    fontSize: 11,
    color: COLORS.gray600,
  },
  // Stats
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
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
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.gray900,
    textAlign: 'center',
  },
  // Badges
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  visaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  visaBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  // Info Box
  infoBox: {
    flexDirection: 'row',
    backgroundColor: COLORS.gray50,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    gap: 10,
    alignItems: 'flex-start',
  },
  infoBoxText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.gray700,
    lineHeight: 20,
  },
  // Sections
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 12,
  },
  description: {
    fontSize: 14,
    color: COLORS.gray700,
    lineHeight: 22,
  },
  // Travel Info
  travelInfoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  travelInfoItem: {
    width: '46%',
    backgroundColor: COLORS.gray50,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  travelInfoLabel: {
    fontSize: 11,
    color: COLORS.gray500,
    fontWeight: '600',
  },
  travelInfoValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.gray900,
    textAlign: 'center',
  },
  // Activities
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
  tagChip: {
    backgroundColor: COLORS.gray100,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  tagText: {
    fontSize: 12,
    color: COLORS.gray600,
    fontWeight: '500',
  },
  // Reviews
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
  reviewForm: {
    backgroundColor: COLORS.gray50,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  reviewFormLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.gray700,
    marginBottom: 8,
  },
  reviewInput: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.gray900,
  },
  reviewTextArea: {
    minHeight: 80,
  },
  submitReviewButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  submitReviewText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  emptyReviews: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  emptyReviewsText: {
    fontSize: 14,
    color: COLORS.gray400,
    marginTop: 8,
  },
  reviewCard: {
    backgroundColor: COLORS.gray50,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  reviewCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  reviewAuthor: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  reviewTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.gray700,
    marginTop: 2,
  },
  reviewRating: {
    flexDirection: 'row',
    gap: 2,
  },
  reviewContent: {
    fontSize: 13,
    color: COLORS.gray600,
    lineHeight: 20,
    marginBottom: 8,
  },
  reviewDate: {
    fontSize: 11,
    color: COLORS.gray400,
  },
  // Footer
  spacer: {
    height: 100,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    ...SHADOWS.medium,
  },
  footerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerPrice: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  footerPriceLabel: {
    fontSize: 12,
    color: COLORS.gray500,
  },
  bookButton: {
    flexDirection: 'row',
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    paddingHorizontal: 28,
    alignItems: 'center',
    gap: 8,
  },
  bookButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
  // Error state
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  errorBackButton: {
    position: 'absolute',
    top: 60,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
    marginTop: 16,
  },
  errorMessage: {
    fontSize: 14,
    color: COLORS.gray500,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  retryButton: {
    flexDirection: 'row',
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
  },
  retryButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
});
