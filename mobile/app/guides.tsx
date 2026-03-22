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
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SHADOWS } from '../constants/colors';
import { GuidesService, Guide } from '../services/guides';
import { useTheme } from '../contexts/ThemeContext';
import { ErrorFallback } from '../components/ErrorFallback';
import { SkeletonLoader } from '../components/SkeletonLoader';

const LANGUAGE_ICONS: Record<string, string> = {
  English: 'EN',
  Swahili: 'SW',
  French: 'FR',
  German: 'DE',
  Spanish: 'ES',
  Italian: 'IT',
  Japanese: 'JA',
  Chinese: 'ZH',
  Arabic: 'AR',
};

const GUIDE_CATEGORIES = [
  { id: 'all', label: 'All', icon: 'view-grid' as const },
  { id: 'cultural', label: 'Cultural', icon: 'temple-buddhist' as const },
  { id: 'adventure', label: 'Adventure', icon: 'hiking' as const },
  { id: 'wildlife', label: 'Wildlife', icon: 'paw' as const },
  { id: 'food', label: 'Food & Drink', icon: 'food-fork-drink' as const },
  { id: 'history', label: 'History', icon: 'castle' as const },
  { id: 'photography', label: 'Photography', icon: 'camera' as const },
];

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
  const [selectedCategory, setSelectedCategory] = useState('all');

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

  const filteredGuides = selectedCategory === 'all'
    ? guides
    : guides.filter((g) =>
        g.specialties?.some((s) =>
          s.toLowerCase().includes(selectedCategory.toLowerCase())
        )
      );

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
          <MaterialCommunityIcons key={i} name="star-outline" size={14} color={theme.border} />
        );
      }
    }
    return stars;
  };

  const renderLanguageBadges = (languages: string[] | undefined) => {
    if (!languages || languages.length === 0) return null;
    return (
      <View style={styles.languageBadgesRow}>
        {languages.slice(0, 3).map((lang) => (
          <View key={lang} style={[styles.languageBadge, { backgroundColor: `${COLORS.info}15`, borderColor: `${COLORS.info}30` }]}>
            <MaterialCommunityIcons name="translate" size={10} color={COLORS.info} />
            <Text style={[styles.languageBadgeText, { color: COLORS.info }]}>
              {LANGUAGE_ICONS[lang] || lang.substring(0, 2).toUpperCase()}
            </Text>
          </View>
        ))}
        {languages.length > 3 && (
          <Text style={[styles.languageMore, { color: theme.textSecondary }]}>+{languages.length - 3}</Text>
        )}
      </View>
    );
  };

  const renderFeaturedGuide = (guide: Guide) => (
    <TouchableOpacity
      key={guide.id}
      style={[styles.featuredCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
      onPress={() => setSelectedGuide(guide)}
      activeOpacity={0.7}
    >
      <LinearGradient
        colors={[`${COLORS.primary}15`, `${COLORS.accent}10`, 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.featuredGradientBorder}
      />
      <View style={styles.featuredAvatarContainer}>
        <MaterialCommunityIcons name="account" size={36} color={COLORS.primary} />
      </View>
      <Text style={[styles.featuredName, { color: theme.text }]} numberOfLines={1}>
        {guide.name || guide.title}
      </Text>
      {guide.destination_name ? (
        <Text style={[styles.featuredLocation, { color: theme.textSecondary }]} numberOfLines={1}>
          {guide.destination_name}
        </Text>
      ) : null}
      <View style={styles.featuredRating}>
        {renderStars(guide.rating || 0)}
      </View>
      {renderLanguageBadges(guide.languages)}
      <Text style={styles.featuredPrice}>
        KES {(guide.price_per_day || 0).toLocaleString()}/day
      </Text>
    </TouchableOpacity>
  );

  const renderGuideCard = (guide: Guide) => (
    <TouchableOpacity
      key={guide.id}
      style={[styles.guideCard, { backgroundColor: theme.card, borderColor: theme.border }]}
      onPress={() => setSelectedGuide(guide)}
      activeOpacity={0.7}
    >
      <View style={styles.guideAvatarContainer}>
        <MaterialCommunityIcons name="account" size={32} color={COLORS.primary} />
      </View>
      <View style={styles.guideInfo}>
        <Text style={[styles.guideName, { color: theme.text }]}>{guide.name || guide.title}</Text>
        {guide.destination_name ? (
          <View style={styles.guideLocationRow}>
            <MaterialCommunityIcons name="map-marker" size={12} color={theme.textSecondary} />
            <Text style={[styles.guideLocation, { color: theme.textSecondary }]}>{guide.destination_name}</Text>
          </View>
        ) : null}
        <View style={styles.guideMetaRow}>
          <View style={styles.ratingRow}>
            {renderStars(guide.rating || 0)}
            <Text style={[styles.reviewCount, { color: theme.textSecondary }]}>({guide.review_count || 0})</Text>
          </View>
        </View>
        {renderLanguageBadges(guide.languages)}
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
        <Text style={[styles.guidePriceLabel, { color: theme.textSecondary }]}>/day</Text>
        {guide.is_available ? (
          <View style={styles.availableBadge}>
            <Text style={styles.availableText}>Available</Text>
          </View>
        ) : (
          <View style={[styles.availableBadge, { backgroundColor: `${theme.textSecondary}20` }]}>
            <Text style={[styles.availableText, { color: theme.textSecondary }]}>Busy</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  const guideHeader = (
    <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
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
            <MaterialCommunityIcons name="magnify" size={20} color={theme.textSecondary} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Search guides by name or destination..."
              placeholderTextColor={theme.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <MaterialCommunityIcons name="close" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Category Filters */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryFilters}
          >
            {GUIDE_CATEGORIES.map((cat) => {
              const isActive = selectedCategory === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    styles.categoryChip,
                    { backgroundColor: isActive ? COLORS.primary : theme.card, borderColor: isActive ? COLORS.primary : theme.border },
                  ]}
                  onPress={() => setSelectedCategory(cat.id)}
                >
                  <MaterialCommunityIcons
                    name={cat.icon as any}
                    size={14}
                    color={isActive ? COLORS.white : theme.textSecondary}
                  />
                  <Text style={[styles.categoryChipText, { color: isActive ? COLORS.white : theme.text }]}>
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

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
              <Text style={[styles.resultCount, { color: theme.textSecondary }]}>{filteredGuides.length} guides</Text>
            </View>

            {filteredGuides.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="account-search" size={48} color={theme.textSecondary} />
                <Text style={[styles.emptyTitle, { color: theme.text }]}>No guides found</Text>
                <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                  {searchQuery ? 'Try a different search term' : 'Check back later for available guides'}
                </Text>
              </View>
            ) : (
              <View style={styles.guidesList}>
                {filteredGuides.map(renderGuideCard)}
              </View>
            )}
          </View>

          <View style={{ height: 32 }} />
      </ScrollView>

      {/* Guide Detail Modal (bottom sheet style) */}
      <Modal
        visible={!!selectedGuide}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedGuide(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHandle} />

            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              <View style={styles.detailHeader}>
                <TouchableOpacity onPress={() => setSelectedGuide(null)}>
                  <MaterialCommunityIcons name="close" size={24} color={theme.textSecondary} />
                </TouchableOpacity>
                <Text style={[styles.detailTitle, { color: theme.text }]}>Guide Profile</Text>
                <View style={{ width: 24 }} />
              </View>

              {selectedGuide && (
                <>
                  <LinearGradient
                    colors={[`${COLORS.primary}20`, `${COLORS.accent}10`, 'transparent']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.detailAvatarGradient}
                  >
                    <View style={styles.detailAvatarSection}>
                      <View style={styles.detailAvatar}>
                        <MaterialCommunityIcons name="account" size={48} color={COLORS.primary} />
                      </View>
                      <Text style={[styles.detailName, { color: theme.text }]}>{selectedGuide.name || selectedGuide.title}</Text>
                      {selectedGuide.destination_name ? (
                        <View style={styles.guideLocationRow}>
                          <MaterialCommunityIcons name="map-marker" size={14} color={theme.textSecondary} />
                          <Text style={[styles.detailLocation, { color: theme.textSecondary }]}>{selectedGuide.destination_name}</Text>
                        </View>
                      ) : null}
                      <View style={[styles.ratingRow, { marginTop: 8 }]}>
                        {renderStars(selectedGuide.rating || 0)}
                        <Text style={[styles.reviewCount, { color: theme.textSecondary }]}>({selectedGuide.review_count || 0} reviews)</Text>
                      </View>
                      {renderLanguageBadges(selectedGuide.languages)}
                    </View>
                  </LinearGradient>

                  {selectedGuide.bio ? (
                    <Text style={[styles.detailBio, { color: theme.textSecondary }]}>{selectedGuide.bio}</Text>
                  ) : null}

                  <View style={[styles.detailStats, { borderColor: theme.border }]}>
                    <View style={styles.detailStat}>
                      <Text style={[styles.detailStatValue, { color: theme.text }]}>{selectedGuide.experience_years || 0}</Text>
                      <Text style={[styles.detailStatLabel, { color: theme.textSecondary }]}>Years Exp.</Text>
                    </View>
                    <View style={styles.detailStat}>
                      <Text style={[styles.detailStatValue, { color: theme.text }]}>{selectedGuide.review_count || 0}</Text>
                      <Text style={[styles.detailStatLabel, { color: theme.textSecondary }]}>Reviews</Text>
                    </View>
                    <View style={styles.detailStat}>
                      <Text style={[styles.detailStatValue, { color: theme.text }]}>
                        {(selectedGuide.languages || []).length || 1}
                      </Text>
                      <Text style={[styles.detailStatLabel, { color: theme.textSecondary }]}>Languages</Text>
                    </View>
                  </View>

                  {selectedGuide.specialties && selectedGuide.specialties.length > 0 ? (
                    <View style={styles.detailSpecialties}>
                      <Text style={[styles.detailSubtitle, { color: theme.text }]}>Specialties</Text>
                      <View style={styles.specialtiesRow}>
                        {selectedGuide.specialties.map((s) => (
                          <View key={s} style={styles.specialtyChip}>
                            <Text style={styles.specialtyText}>{s}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  <View style={[styles.detailPriceRow, { borderTopColor: theme.border }]}>
                    <View>
                      <Text style={[styles.detailPriceLabel, { color: theme.textSecondary }]}>Price per day</Text>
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
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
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
  title: { fontSize: 20, fontWeight: '700' },

  // Error / Empty
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: 16, fontWeight: '600', marginTop: 16 },
  emptySubtitle: { fontSize: 13, marginTop: 4, textAlign: 'center' },

  // Search
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15 },

  // Category filters
  categoryFilters: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: '600',
  },

  // Featured Section
  featuredSection: {
    marginVertical: 12,
    paddingVertical: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  resultCount: { fontSize: 13, fontWeight: '600' },
  featuredCard: {
    width: 150,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  featuredGradientBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 12,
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
  featuredName: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  featuredLocation: { fontSize: 12, marginTop: 2 },
  featuredRating: { flexDirection: 'row', marginTop: 6, gap: 1 },
  featuredPrice: { fontSize: 12, fontWeight: '600', color: COLORS.primary, marginTop: 6 },

  // Language badges
  languageBadgesRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  languageBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  languageBadgeText: { fontSize: 9, fontWeight: '700' },
  languageMore: { fontSize: 10, fontWeight: '600' },

  // Guide List
  listSection: { marginVertical: 8 },
  guidesList: { paddingHorizontal: 16 },
  guideCard: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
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
  guideName: { fontSize: 15, fontWeight: '700' },
  guideLocationRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  guideLocation: { fontSize: 12 },
  guideMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  reviewCount: { fontSize: 12, marginLeft: 4 },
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
  guidePriceLabel: { fontSize: 11 },
  availableBadge: {
    backgroundColor: `${COLORS.success}15`,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginTop: 6,
  },
  availableText: { fontSize: 11, fontWeight: '600', color: COLORS.success },

  // Modal (bottom sheet style)
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 12,
    paddingBottom: 40,
    maxHeight: '90%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginBottom: 8,
  },

  // Guide Detail
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 20,
  },
  detailTitle: { fontSize: 18, fontWeight: '700' },
  detailAvatarGradient: {
    borderRadius: 12,
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 20,
  },
  detailAvatarSection: { alignItems: 'center' },
  detailAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailName: { fontSize: 20, fontWeight: '700' },
  detailLocation: { fontSize: 13 },
  detailBio: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  detailStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    marginBottom: 16,
    marginHorizontal: 20,
  },
  detailStat: { alignItems: 'center' },
  detailStatValue: { fontSize: 18, fontWeight: '700' },
  detailStatLabel: { fontSize: 12, marginTop: 2 },
  detailSpecialties: { marginBottom: 16, paddingHorizontal: 20 },
  detailSubtitle: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  detailPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 16,
    borderTopWidth: 1,
    paddingHorizontal: 20,
  },
  detailPriceLabel: { fontSize: 12 },
  detailPriceValue: { fontSize: 20, fontWeight: '700', color: COLORS.primary },
  bookButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  bookButtonDisabled: { backgroundColor: '#D1D5DB' },
  bookButtonText: { fontSize: 15, fontWeight: '700', color: COLORS.white },
});
