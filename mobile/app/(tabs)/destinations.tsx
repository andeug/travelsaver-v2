import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
  Dimensions,
} from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { COLORS } from '../../constants/colors';
import { useTheme } from '../../contexts/ThemeContext';
import { ApiClient } from '../../services/api';
import { DestinationsService } from '../../services/destinations';
import { ErrorFallback } from '../../components/ErrorFallback';
import { SkeletonLoader } from '../../components/SkeletonLoader';

const CATEGORIES = ['All', 'Beach', 'Mountain', 'City', 'Adventure', 'Cultural', 'Wildlife'];

type CategoryKey = 'Beach' | 'Mountain' | 'City' | 'Adventure' | 'Cultural' | 'Wildlife';

const CATEGORY_CONFIG: Record<CategoryKey, { icon: string; color: string }> = {
  Beach: { icon: 'umbrella-beach', color: '#3B82F6' },
  Mountain: { icon: 'image-filter-hdr', color: '#10B981' },
  City: { icon: 'city', color: '#8B5CF6' },
  Adventure: { icon: 'hiking', color: '#F97316' },
  Cultural: { icon: 'temple-hindu', color: '#EF4444' },
  Wildlife: { icon: 'elephant', color: '#92400E' },
};

function getDestinationImageUrl(dest: any): string | null {
  if (dest.images && Array.isArray(dest.images) && dest.images.length > 0) {
    const primary = dest.images.find((img: any) => img.is_primary);
    return (primary || dest.images[0]).url || null;
  }
  if (dest.gallery && Array.isArray(dest.gallery) && dest.gallery.length > 0) {
    return dest.gallery[0];
  }
  if (dest.image_url) return dest.image_url;
  return null;
}

export default function DestinationsScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [destinations, setDestinations] = useState<any[]>([]);
  const [featured, setFeatured] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCategories, setShowCategories] = useState(true);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce search input - 400ms delay to reduce API calls
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 400);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [searchQuery]);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', '30');
      if (debouncedQuery) params.set('search', debouncedQuery);

      const [allRes, featRes] = await Promise.all([
        ApiClient.get<any>(`/destinations?${params.toString()}`),
        ApiClient.get<any>('/destinations?featured_only=true&limit=5'),
      ]);

      if (allRes.success && allRes.data) {
        const items = allRes.data.destinations || allRes.data.items || allRes.data || [];
        setDestinations(Array.isArray(items) ? items : []);
      }

      if (featRes.success && featRes.data) {
        const items = featRes.data.destinations || featRes.data.items || featRes.data || [];
        setFeatured(Array.isArray(items) ? items.slice(0, 5) : []);
      }
    } catch (e: any) {
      console.error('Destinations fetch error:', e);
      setError(e.message || 'Failed to load destinations');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [debouncedQuery]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Fetch wishlist on mount
  useEffect(() => {
    DestinationsService.getWishlist()
      .then((items) => {
        setWishlistIds(new Set(items.map((w) => w.destination_id)));
      })
      .catch(() => {
        // Silently fail — user may not be logged in
      });
  }, []);

  const toggleWishlist = async (destinationId: string) => {
    const isWishlisted = wishlistIds.has(destinationId);
    // Optimistic update
    setWishlistIds((prev) => {
      const next = new Set(prev);
      if (isWishlisted) {
        next.delete(destinationId);
      } else {
        next.add(destinationId);
      }
      return next;
    });
    try {
      if (isWishlisted) {
        await DestinationsService.removeFromWishlist(destinationId);
      } else {
        await DestinationsService.addToWishlist(destinationId);
      }
    } catch (_e) {
      // Revert on failure
      setWishlistIds((prev) => {
        const next = new Set(prev);
        if (isWishlisted) {
          next.add(destinationId);
        } else {
          next.delete(destinationId);
        }
        return next;
      });
    }
  };

  const filtered = destinations.filter(d => {
    if (selectedCategory === 'All') return true;
    const tags = (d.tags || d.category || '').toLowerCase();
    return tags.includes(selectedCategory.toLowerCase());
  });

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Destinations</Text>
        </View>
        <View style={{ padding: 16 }}>
          <SkeletonLoader width="100%" height={44} borderRadius={12} />
          <View style={{ marginTop: 16 }}>
            <SkeletonLoader variant="card" count={3} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (error && destinations.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Destinations</Text>
        </View>
        <ErrorFallback
          message={error}
          onRetry={() => {
            setLoading(true);
            fetchData();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]}>Destinations</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} tintColor={theme.primary} />}
      >
        {/* Search bar with filter button */}
        <View style={styles.searchRow}>
          <View style={[styles.searchContainer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MaterialCommunityIcons name="magnify" size={20} color={theme.textSecondary} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Search destinations..."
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
          <TouchableOpacity
            style={[styles.filterButton, { backgroundColor: theme.primary }]}
            onPress={() => setShowCategories((prev) => !prev)}
          >
            <MaterialCommunityIcons name="tune-vertical" size={20} color={COLORS.white} />
          </TouchableOpacity>
        </View>

        {/* Category chips with icons and colors */}
        {showCategories && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.categoryContainer, { backgroundColor: theme.surface }]} contentContainerStyle={styles.categoryContent}>
          {CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat;
            const config = CATEGORY_CONFIG[cat as CategoryKey];
            const chipColor = config ? config.color : theme.primary;
            const chipIcon = config ? config.icon : 'earth';

            return (
              <TouchableOpacity
                key={cat}
                style={[
                  styles.categoryButton,
                  {
                    borderColor: isActive ? chipColor : theme.border,
                    backgroundColor: isActive ? `${chipColor}15` : (isDark ? theme.background : COLORS.gray50),
                  },
                ]}
                onPress={() => setSelectedCategory(cat)}
              >
                {cat !== 'All' && (
                  <MaterialCommunityIcons
                    name={chipIcon as any}
                    size={14}
                    color={isActive ? chipColor : theme.textSecondary}
                    style={{ marginRight: 4 }}
                  />
                )}
                <Text style={[
                  styles.categoryText,
                  { color: isActive ? chipColor : theme.textSecondary },
                  isActive && { fontWeight: '700' },
                ]}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>}

        {/* Featured section with wider cards and gradient */}
        {selectedCategory === 'All' && featured.length > 0 && (
          <View style={[styles.featuredSection, { backgroundColor: theme.surface }]}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Featured</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 12 }}>
              {featured.map((dest) => (
                <TouchableOpacity
                  key={dest.id}
                  style={[styles.featuredCard, { backgroundColor: isDark ? theme.background : COLORS.gray50, borderColor: theme.border }]}
                  onPress={() => router.push({ pathname: '/destination/[id]', params: { id: dest.id } })}
                >
                  {getDestinationImageUrl(dest) ? (
                    <View style={styles.featuredImageContainer}>
                      <Image
                        source={{ uri: getDestinationImageUrl(dest)! }}
                        style={styles.featuredImage}
                        resizeMode="cover"
                      />
                    </View>
                  ) : (
                    <LinearGradient
                      colors={isDark ? ['#0F766E', '#115E59'] : ['#0F766E', '#14B8A6']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.featuredGradient}
                    >
                      <MaterialCommunityIcons name="map-marker" size={32} color={COLORS.white} />
                    </LinearGradient>
                  )}
                  {/* Wishlist heart icon */}
                  <TouchableOpacity
                    style={styles.wishlistIcon}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    onPress={(e) => { e.stopPropagation(); toggleWishlist(dest.id); }}
                  >
                    <MaterialCommunityIcons
                      name={wishlistIds.has(dest.id) ? 'heart' : 'heart-outline'}
                      size={18}
                      color={wishlistIds.has(dest.id) ? COLORS.error : theme.textSecondary}
                    />
                  </TouchableOpacity>
                  <Text style={[styles.featuredName, { color: theme.text }]}>{dest.name}</Text>
                  <Text style={[styles.featuredCountry, { color: theme.textSecondary }]}>{dest.country}</Text>
                  {(dest.rating || 0) > 4.5 && (
                    <View style={styles.popularBadge}>
                      <MaterialCommunityIcons name="fire" size={10} color={COLORS.white} />
                      <Text style={styles.popularBadgeText}>Popular</Text>
                    </View>
                  )}
                  <Text style={[styles.featuredPrice, { color: theme.primary }]}>From KES {(dest.price_from || 0).toLocaleString()}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Destination grid */}
        <View style={styles.gridSection}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>All Destinations</Text>
            <Text style={[styles.resultCount, { color: theme.textSecondary }]}>{filtered.length} results</Text>
          </View>

          {filtered.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="map-search" size={48} color={theme.textSecondary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No destinations found</Text>
              {searchQuery.length > 0 && (
                <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>
                  Try searching for "beach", "safari", or "city break"
                </Text>
              )}
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  style={[styles.clearSearchButton, { backgroundColor: theme.primary }]}
                  onPress={() => setSearchQuery('')}
                >
                  <Text style={styles.clearSearchButtonText}>Clear Search</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.grid}>
              {filtered.map((dest) => {
                const rating = parseFloat(dest.rating) || 0;
                const isPopular = rating > 4.5;
                const imageUrl = getDestinationImageUrl(dest);

                return (
                  <TouchableOpacity
                    key={dest.id}
                    style={[styles.destCard, { backgroundColor: theme.card, borderColor: theme.border }]}
                    accessibilityLabel={`${dest.name}, ${dest.country}. From KES ${(dest.price_from || 0).toLocaleString()}. Rating ${dest.rating || '4.5'}`}
                    onPress={() => router.push({ pathname: '/destination/[id]', params: { id: dest.id } })}
                    activeOpacity={0.8}
                  >
                    {/* Airbnb-style: large image on top */}
                    <View style={styles.destCardImageContainer}>
                      {imageUrl ? (
                        <Image
                          source={{ uri: imageUrl }}
                          style={styles.destCardImageLarge}
                          resizeMode="cover"
                        />
                      ) : (
                        <LinearGradient
                          colors={isDark ? [`${theme.primary}40`, `${theme.primary}20`] : [`${theme.primary}20`, `${theme.primary}08`]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.destCardImageLarge}
                        >
                          <MaterialCommunityIcons name="map-marker" size={40} color={theme.primary} />
                        </LinearGradient>
                      )}
                      {/* Wishlist heart on image */}
                      <TouchableOpacity
                        style={styles.destCardHeart}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        onPress={(e) => { e.stopPropagation(); toggleWishlist(dest.id); }}
                      >
                        <MaterialCommunityIcons
                          name={wishlistIds.has(dest.id) ? 'heart' : 'heart-outline'}
                          size={20}
                          color={wishlistIds.has(dest.id) ? COLORS.error : '#FFFFFF'}
                        />
                      </TouchableOpacity>
                      {isPopular && (
                        <View style={styles.destCardPopularBadge}>
                          <MaterialCommunityIcons name="fire" size={10} color={COLORS.white} />
                          <Text style={styles.destCardPopularText}>Popular</Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.destCardInfo}>
                      <View style={styles.destCardNameRow}>
                        <Text style={[styles.destCardName, { color: theme.text }]} numberOfLines={1}>{dest.name}</Text>
                        <View style={styles.destCardRatingRow}>
                          <MaterialCommunityIcons name="star" size={14} color="#F59E0B" />
                          <Text style={[styles.destCardRating, { color: theme.text }]}>{dest.rating || '4.5'}</Text>
                        </View>
                      </View>
                      <Text style={[styles.destCardCountry, { color: theme.textSecondary }]}>{dest.country}</Text>
                      <Text style={[styles.destCardPrice, { color: theme.text }]}>
                        From <Text style={{ fontWeight: '700' }}>KES {(dest.price_from || 0).toLocaleString()}</Text>
                        <Text style={{ color: theme.textSecondary, fontWeight: '400' }}> / person</Text>
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1 },
  title: { fontSize: 28, fontWeight: '700' },
  searchRow: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginVertical: 12, gap: 8 },
  searchContainer: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15 },
  filterButton: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  categoryContainer: {},
  categoryContent: { paddingHorizontal: 12, paddingVertical: 12, gap: 8 },
  categoryButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  categoryText: { fontSize: 13, fontWeight: '600' },
  featuredSection: { marginVertical: 16, paddingVertical: 12 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  resultCount: { fontSize: 13, fontWeight: '600' },
  featuredCard: { width: 180, borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1, position: 'relative' },
  featuredGradient: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  featuredImageContainer: { width: 180, height: 100, borderRadius: 10, overflow: 'hidden', marginBottom: 4 },
  featuredImage: { width: '100%', height: '100%' },
  featuredName: { fontSize: 14, fontWeight: '700', marginTop: 10, textAlign: 'center' },
  featuredCountry: { fontSize: 12, marginTop: 2 },
  featuredPrice: { fontSize: 12, fontWeight: '600', marginTop: 6 },
  wishlistIcon: { position: 'absolute', top: 10, right: 10 },
  popularBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EF4444', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginTop: 6, gap: 3 },
  popularBadgeText: { color: COLORS.white, fontSize: 10, fontWeight: '700' },
  popularBadgeSmall: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EF4444', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, marginLeft: 4, gap: 2 },
  popularBadgeSmallText: { color: COLORS.white, fontSize: 9, fontWeight: '700' },
  gridSection: { marginVertical: 16 },
  grid: { paddingHorizontal: 16 },
  destCard: { borderRadius: 14, marginBottom: 16, borderWidth: 1, overflow: 'hidden' },
  destCardImageContainer: { position: 'relative', width: '100%', height: 180, overflow: 'hidden' },
  destCardImageLarge: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' },
  destCardHeart: {
    position: 'absolute', top: 10, right: 10,
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center',
  },
  destCardPopularBadge: {
    position: 'absolute', top: 10, left: 10,
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#EF4444', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, gap: 3,
  },
  destCardPopularText: { color: COLORS.white, fontSize: 10, fontWeight: '700' },
  destCardInfo: { padding: 12 },
  destCardNameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  destCardName: { fontSize: 16, fontWeight: '700', flex: 1, marginRight: 8 },
  destCardRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  destCardRating: { fontSize: 13, fontWeight: '600' },
  destCardCountry: { fontSize: 13, marginTop: 2 },
  destCardPrice: { fontSize: 14, marginTop: 6 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, fontWeight: '600', marginTop: 16 },
  emptySubtext: { fontSize: 13, marginTop: 6, textAlign: 'center' },
  clearSearchButton: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  clearSearchButtonText: { color: COLORS.white, fontSize: 14, fontWeight: '600' },
});
