import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';
import { GuidesService, Guide } from '../services/guides';
import { useTheme } from '../contexts/ThemeContext';
import { ErrorFallback } from '../components/ErrorFallback';
import { SkeletonLoader } from '../components/SkeletonLoader';

export default function GuidesScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [guides, setGuides] = useState<Guide[]>([]);
  const [featured, setFeatured] = useState<Guide[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGuide, setSelectedGuide] = useState<Guide | null>(null);

  const fetchGuides = useCallback(async () => {
    try {
      setError(null);
      const params: { search?: string; limit?: number } = { limit: 30 };
      if (searchQuery) params.search = searchQuery;

      const [allRes, featRes] = await Promise.all([
        GuidesService.listGuides(params).catch(() => ({ guides: [], total: 0, skip: 0, limit: 30 })),
        GuidesService.listGuides({ featured_only: true, limit: 5 }).catch(() => ({ guides: [], total: 0, skip: 0, limit: 5 })),
      ]);

      const allItems = allRes.guides || allRes || [];
      setGuides(Array.isArray(allItems) ? allItems : []);

      const featItems = featRes.guides || featRes || [];
      setFeatured(Array.isArray(featItems) ? featItems.slice(0, 5) : []);
    } catch (e: any) {
      console.error('Guides fetch error:', e);
      setError(e.message || 'Failed to load guides');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    fetchGuides();
  }, [fetchGuides]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchGuides();
  }, [fetchGuides]);

  const handleBookGuide = async (guide: Guide) => {
    Alert.alert(
      'Book Guide',
      `Would you like to book ${guide.name || guide.title} at KES ${(guide.price_per_day || 0).toLocaleString()}/day?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Book Now',
          onPress: async () => {
            try {
              await GuidesService.bookGuide(guide.id);
              Alert.alert('Success', 'Guide booking request sent!');
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Failed to book guide');
            }
          },
        },
      ]
    );
  };

  const renderStars = (rating: number) => {
    const stars = [];
    const fullStars = Math.floor(rating);
    const hasHalf = rating - fullStars >= 0.5;

    for (let i = 0; i < 5; i++) {
      if (i < fullStars) {
        stars.push(
          <MaterialCommunityIcons key={i} name="star" size={14} color={COLORS.accent} />
        );
      } else if (i === fullStars && hasHalf) {
        stars.push(
          <MaterialCommunityIcons key={i} name="star-half-full" size={14} color={COLORS.accent} />
        );
      } else {
        stars.push(
          <MaterialCommunityIcons key={i} name="star-outline" size={14} color={COLORS.gray300} />
        );
      }
    }
    return stars;
  };

  const renderFeaturedGuide = (guide: Guide) => (
    <TouchableOpacity
      key={guide.id}
      style={[styles.featuredCard, { backgroundColor: theme.background }]}
      onPress={() => setSelectedGuide(guide)}
      activeOpacity={0.7}
    >
      <View style={styles.featuredAvatarContainer}>
        <MaterialCommunityIcons name="account" size={36} color={COLORS.primary} />
      </View>
      <Text style={styles.featuredName} numberOfLines={1}>
        {guide.name || guide.title}
      </Text>
      {guide.destination_name ? (
        <Text style={styles.featuredLocation} numberOfLines={1}>
          {guide.destination_name}
        </Text>
      ) : null}
      <View style={styles.featuredRating}>
        {renderStars(guide.rating || 0)}
      </View>
      <Text style={styles.featuredPrice}>
        KES {(guide.price_per_day || 0).toLocaleString()}/day
      </Text>
    </TouchableOpacity>
  );

  const renderGuideCard = (guide: Guide) => (
    <TouchableOpacity
      key={guide.id}
      style={styles.guideCard}
      onPress={() => setSelectedGuide(guide)}
      activeOpacity={0.7}
    >
      <View style={styles.guideAvatarContainer}>
        <MaterialCommunityIcons name="account" size={32} color={COLORS.primary} />
      </View>
      <View style={styles.guideInfo}>
        <Text style={styles.guideName}>{guide.name || guide.title}</Text>
        {guide.destination_name ? (
          <View style={styles.guideLocationRow}>
            <MaterialCommunityIcons name="map-marker" size={12} color={COLORS.gray500} />
            <Text style={styles.guideLocation}>{guide.destination_name}</Text>
          </View>
        ) : null}
        <View style={styles.guideMetaRow}>
          <View style={styles.ratingRow}>
            {renderStars(guide.rating || 0)}
            <Text style={styles.reviewCount}>({guide.review_count || 0})</Text>
          </View>
        </View>
        {guide.specialties && guide.specialties.length > 0 ? (
          <View style={styles.specialtiesRow}>
            {guide.specialties.slice(0, 2).map((s) => (
              <View key={s} style={styles.specialtyChip}>
                <Text style={styles.specialtyText}>{s}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      <View style={styles.guidePriceColumn}>
        <Text style={styles.guidePrice}>KES {(guide.price_per_day || 0).toLocaleString()}</Text>
        <Text style={styles.guidePriceLabel}>/day</Text>
        {guide.is_available ? (
          <View style={styles.availableBadge}>
            <Text style={styles.availableText}>Available</Text>
          </View>
        ) : (
          <View style={[styles.availableBadge, { backgroundColor: `${COLORS.gray400}20` }]}>
            <Text style={[styles.availableText, { color: COLORS.gray500 }]}>Busy</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  const guideHeader = (
    <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.gray900} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Travel Guides</Text>
        <View style={{ width: 40 }} />
      </View>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        {guideHeader}
        <View style={{ padding: 16 }}>
          <SkeletonLoader variant="card" count={4} />
        </View>
      </SafeAreaView>
    );
  }

  if (error && guides.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        {guideHeader}
        <ErrorFallback
          message={error}
          onRetry={() => {
            setLoading(true);
            fetchGuides();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {guideHeader}

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
          {/* Search */}
          <View style={[styles.searchContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <MaterialCommunityIcons name="magnify" size={20} color={COLORS.gray500} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search guides by name or destination..."
              placeholderTextColor={COLORS.gray400}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <MaterialCommunityIcons name="close" size={20} color={COLORS.gray500} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Featured Guides */}
          {!searchQuery && featured.length > 0 ? (
            <View style={[styles.featuredSection, { backgroundColor: theme.card }]}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Featured Guides</Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 12, gap: 12 }}
              >
                {featured.map(renderFeaturedGuide)}
              </ScrollView>
            </View>
          ) : null}

          {/* All Guides */}
          <View style={styles.listSection}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {searchQuery ? 'Search Results' : 'All Guides'}
              </Text>
              <Text style={styles.resultCount}>{guides.length} guides</Text>
            </View>

            {guides.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="account-search" size={48} color={COLORS.gray400} />
                <Text style={styles.emptyTitle}>No guides found</Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery ? 'Try a different search term' : 'Check back later for available guides'}
                </Text>
              </View>
            ) : (
              <View style={styles.guidesList}>
                {guides.map(renderGuideCard)}
              </View>
            )}
          </View>

          {/* Guide Detail (inline instead of navigation) */}
          {selectedGuide ? (
            <View style={styles.detailOverlay}>
              <View style={[styles.detailCard, { backgroundColor: theme.card }]}>
                <View style={styles.detailHeader}>
                  <TouchableOpacity onPress={() => setSelectedGuide(null)}>
                    <MaterialCommunityIcons name="close" size={24} color={COLORS.gray700} />
                  </TouchableOpacity>
                  <Text style={styles.detailTitle}>Guide Profile</Text>
                  <View style={{ width: 24 }} />
                </View>

                <View style={styles.detailAvatarSection}>
                  <View style={styles.detailAvatar}>
                    <MaterialCommunityIcons name="account" size={48} color={COLORS.primary} />
                  </View>
                  <Text style={styles.detailName}>{selectedGuide.name || selectedGuide.title}</Text>
                  {selectedGuide.destination_name ? (
                    <View style={styles.guideLocationRow}>
                      <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.gray500} />
                      <Text style={styles.detailLocation}>{selectedGuide.destination_name}</Text>
                    </View>
                  ) : null}
                  <View style={[styles.ratingRow, { marginTop: 8 }]}>
                    {renderStars(selectedGuide.rating || 0)}
                    <Text style={styles.reviewCount}>({selectedGuide.review_count || 0} reviews)</Text>
                  </View>
                </View>

                {selectedGuide.bio ? (
                  <Text style={styles.detailBio}>{selectedGuide.bio}</Text>
                ) : null}

                <View style={styles.detailStats}>
                  <View style={styles.detailStat}>
                    <Text style={styles.detailStatValue}>{selectedGuide.experience_years || 0}</Text>
                    <Text style={styles.detailStatLabel}>Years Exp.</Text>
                  </View>
                  <View style={styles.detailStat}>
                    <Text style={styles.detailStatValue}>{selectedGuide.review_count || 0}</Text>
                    <Text style={styles.detailStatLabel}>Reviews</Text>
                  </View>
                  <View style={styles.detailStat}>
                    <Text style={styles.detailStatValue}>
                      {(selectedGuide.languages || []).length || 1}
                    </Text>
                    <Text style={styles.detailStatLabel}>Languages</Text>
                  </View>
                </View>

                {selectedGuide.specialties && selectedGuide.specialties.length > 0 ? (
                  <View style={styles.detailSpecialties}>
                    <Text style={styles.detailSubtitle}>Specialties</Text>
                    <View style={styles.specialtiesRow}>
                      {selectedGuide.specialties.map((s) => (
                        <View key={s} style={styles.specialtyChip}>
                          <Text style={styles.specialtyText}>{s}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                <View style={styles.detailPriceRow}>
                  <View>
                    <Text style={styles.detailPriceLabel}>Price per day</Text>
                    <Text style={styles.detailPriceValue}>
                      KES {(selectedGuide.price_per_day || 0).toLocaleString()}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.bookButton,
                      !selectedGuide.is_available && styles.bookButtonDisabled,
                    ]}
                    onPress={() => handleBookGuide(selectedGuide)}
                    disabled={!selectedGuide.is_available}
                  >
                    <Text style={styles.bookButtonText}>
                      {selectedGuide.is_available ? 'Book Guide' : 'Unavailable'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : null}

          <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  centered: { justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.gray900 },

  // Error / Empty
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  errorText: { fontSize: 15, color: COLORS.gray600, marginTop: 12, textAlign: 'center' },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
  },
  retryText: { color: COLORS.white, fontWeight: '600', fontSize: 14 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: COLORS.gray700, marginTop: 16 },
  emptySubtitle: { fontSize: 13, color: COLORS.gray500, marginTop: 4, textAlign: 'center' },

  // Search
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: COLORS.gray900 },

  // Featured Section
  featuredSection: {
    marginVertical: 12,
    backgroundColor: COLORS.white,
    paddingVertical: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },
  resultCount: { fontSize: 13, color: COLORS.gray500, fontWeight: '600' },
  featuredCard: {
    width: 150,
    backgroundColor: COLORS.gray50,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  featuredAvatarContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  featuredName: { fontSize: 14, fontWeight: '700', color: COLORS.gray900, textAlign: 'center' },
  featuredLocation: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  featuredRating: { flexDirection: 'row', marginTop: 6, gap: 1 },
  featuredPrice: { fontSize: 12, fontWeight: '600', color: COLORS.primary, marginTop: 6 },

  // Guide List
  listSection: { marginVertical: 8 },
  guidesList: { paddingHorizontal: 16 },
  guideCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.gray100,
  },
  guideAvatarContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  guideInfo: { flex: 1 },
  guideName: { fontSize: 15, fontWeight: '700', color: COLORS.gray900 },
  guideLocationRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  guideLocation: { fontSize: 12, color: COLORS.gray500 },
  guideMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  reviewCount: { fontSize: 12, color: COLORS.gray500, marginLeft: 4 },
  specialtiesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 },
  specialtyChip: {
    backgroundColor: `${COLORS.secondary}10`,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  specialtyText: { fontSize: 11, color: COLORS.secondary, fontWeight: '500' },
  guidePriceColumn: { alignItems: 'flex-end', justifyContent: 'center' },
  guidePrice: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  guidePriceLabel: { fontSize: 11, color: COLORS.gray500 },
  availableBadge: {
    backgroundColor: `${COLORS.success}15`,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginTop: 6,
  },
  availableText: { fontSize: 11, fontWeight: '600', color: COLORS.success },

  // Guide Detail (overlay card)
  detailOverlay: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
  },
  detailCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 20,
    ...SHADOWS.medium,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  detailTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },
  detailAvatarSection: { alignItems: 'center', marginBottom: 16 },
  detailAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailName: { fontSize: 20, fontWeight: '700', color: COLORS.gray900 },
  detailLocation: { fontSize: 13, color: COLORS.gray500 },
  detailBio: {
    fontSize: 14,
    color: COLORS.gray700,
    lineHeight: 20,
    marginBottom: 16,
    textAlign: 'center',
  },
  detailStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.gray100,
    marginBottom: 16,
  },
  detailStat: { alignItems: 'center' },
  detailStatValue: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },
  detailStatLabel: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  detailSpecialties: { marginBottom: 16 },
  detailSubtitle: { fontSize: 14, fontWeight: '600', color: COLORS.gray700, marginBottom: 8 },
  detailPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
  },
  detailPriceLabel: { fontSize: 12, color: COLORS.gray500 },
  detailPriceValue: { fontSize: 20, fontWeight: '700', color: COLORS.primary },
  bookButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  bookButtonDisabled: { backgroundColor: COLORS.gray300 },
  bookButtonText: { fontSize: 15, fontWeight: '700', color: COLORS.white },
});
