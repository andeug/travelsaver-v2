import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../../constants/colors';
import { useTheme } from '../../contexts/ThemeContext';
import { ApiClient } from '../../services/api';
import { ErrorFallback } from '../../components/ErrorFallback';
import { SkeletonLoader } from '../../components/SkeletonLoader';

const CATEGORIES = ['All', 'Beach', 'Mountain', 'City', 'Adventure', 'Cultural', 'Wildlife'];

export default function DestinationsScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [destinations, setDestinations] = useState<any[]>([]);
  const [featured, setFeatured] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', '30');
      if (searchQuery) params.set('search', searchQuery);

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
  }, [searchQuery]);

  useEffect(() => { fetchData(); }, [fetchData]);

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

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.categoryContainer, { backgroundColor: theme.surface }]} contentContainerStyle={styles.categoryContent}>
          {CATEGORIES.map((cat) => (
            <TouchableOpacity
              key={cat}
              style={[
                styles.categoryButton,
                { borderColor: theme.border, backgroundColor: isDark ? theme.background : COLORS.gray50 },
                selectedCategory === cat && styles.categoryButtonActive,
              ]}
              onPress={() => setSelectedCategory(cat)}
            >
              <Text style={[styles.categoryText, { color: theme.textSecondary }, selectedCategory === cat && styles.categoryTextActive]}>{cat}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {selectedCategory === 'All' && featured.length > 0 && (
          <View style={[styles.featuredSection, { backgroundColor: theme.surface }]}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Featured</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 12 }}>
              {featured.map((dest) => (
                <TouchableOpacity key={dest.id} style={[styles.featuredCard, { backgroundColor: isDark ? theme.background : COLORS.gray50, borderColor: theme.border }]} onPress={() => router.push({ pathname: '/destination/[id]', params: { id: dest.id } })}>
                  <MaterialCommunityIcons name="map-marker" size={28} color={theme.primary} />
                  <Text style={[styles.featuredName, { color: theme.text }]}>{dest.name}</Text>
                  <Text style={[styles.featuredCountry, { color: theme.textSecondary }]}>{dest.country}</Text>
                  <Text style={[styles.featuredPrice, { color: theme.primary }]}>From KES {(dest.price_from || 0).toLocaleString()}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.gridSection}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>All Destinations</Text>
            <Text style={[styles.resultCount, { color: theme.textSecondary }]}>{filtered.length} results</Text>
          </View>

          {filtered.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="map-search" size={48} color={theme.textSecondary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No destinations found</Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {filtered.map((dest) => (
                <TouchableOpacity
                  key={dest.id}
                  style={[styles.destCard, { backgroundColor: theme.card, borderColor: theme.border }]}
                  accessibilityLabel={`${dest.name}, ${dest.country}. From KES ${(dest.price_from || 0).toLocaleString()}. Rating ${dest.rating || '4.5'}`}
                  onPress={() => router.push({ pathname: '/destination/[id]', params: { id: dest.id } })}
                >
                  <View style={[styles.destCardIcon, { backgroundColor: `${theme.primary}10` }]}>
                    <MaterialCommunityIcons name="map-marker" size={32} color={theme.primary} />
                  </View>
                  <View style={styles.destCardInfo}>
                    <Text style={[styles.destCardName, { color: theme.text }]}>{dest.name}</Text>
                    <Text style={[styles.destCardCountry, { color: theme.textSecondary }]}>{dest.country}</Text>
                    <View style={styles.destCardMeta}>
                      <MaterialCommunityIcons name="star" size={14} color="#F59E0B" />
                      <Text style={[styles.destCardRating, { color: theme.textSecondary }]}>{dest.rating || '4.5'} ({dest.review_count || 0})</Text>
                      <Text style={[styles.destCardPrice, { color: theme.primary }]}>From KES {(dest.price_from || 0).toLocaleString()}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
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
  searchContainer: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginVertical: 12, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15 },
  categoryContainer: {},
  categoryContent: { paddingHorizontal: 12, paddingVertical: 12, gap: 8 },
  categoryButton: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  categoryButtonActive: { borderColor: COLORS.primary, backgroundColor: `${COLORS.primary}10` },
  categoryText: { fontSize: 13, fontWeight: '600' },
  categoryTextActive: { color: COLORS.primary },
  featuredSection: { marginVertical: 16, paddingVertical: 12 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  resultCount: { fontSize: 13, fontWeight: '600' },
  featuredCard: { width: 150, borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1 },
  featuredName: { fontSize: 14, fontWeight: '700', marginTop: 8, textAlign: 'center' },
  featuredCountry: { fontSize: 12, marginTop: 2 },
  featuredPrice: { fontSize: 12, fontWeight: '600', marginTop: 6 },
  gridSection: { marginVertical: 16 },
  grid: { paddingHorizontal: 16 },
  destCard: { flexDirection: 'row', borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1 },
  destCardIcon: { width: 56, height: 56, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  destCardInfo: { flex: 1 },
  destCardName: { fontSize: 15, fontWeight: '700' },
  destCardCountry: { fontSize: 12, marginTop: 2 },
  destCardMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 4 },
  destCardRating: { fontSize: 12, marginRight: 8 },
  destCardPrice: { fontSize: 12, fontWeight: '600' },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, fontWeight: '600', marginTop: 16 },
});
