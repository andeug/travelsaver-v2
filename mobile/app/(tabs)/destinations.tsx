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
import { ApiClient } from '../../services/api';

const CATEGORIES = ['All', 'Beach', 'Mountain', 'City', 'Adventure', 'Cultural', 'Wildlife'];

export default function DestinationsScreen() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [destinations, setDestinations] = useState<any[]>([]);
  const [featured, setFeatured] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set('limit', '30');
      if (searchQuery) params.set('search', searchQuery);

      const [allRes, featRes] = await Promise.all([
        ApiClient.get<any>(`/destinations?${params.toString()}`),
        ApiClient.get<any>('/destinations?featured_only=true&limit=5'),
      ]);

      if (allRes.success && allRes.data) {
        const items = allRes.data.items || allRes.data || [];
        setDestinations(Array.isArray(items) ? items : []);
      }

      if (featRes.success && featRes.data) {
        const items = featRes.data.items || featRes.data || [];
        setFeatured(Array.isArray(items) ? items.slice(0, 5) : []);
      }
    } catch (e) {
      console.error('Destinations fetch error:', e);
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
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Destinations</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} tintColor={COLORS.primary} />}
      >
        <View style={styles.searchContainer}>
          <MaterialCommunityIcons name="magnify" size={20} color={COLORS.gray500} style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search destinations..."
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

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryContainer} contentContainerStyle={styles.categoryContent}>
          {CATEGORIES.map((cat) => (
            <TouchableOpacity
              key={cat}
              style={[styles.categoryButton, selectedCategory === cat && styles.categoryButtonActive]}
              onPress={() => setSelectedCategory(cat)}
            >
              <Text style={[styles.categoryText, selectedCategory === cat && styles.categoryTextActive]}>{cat}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {selectedCategory === 'All' && featured.length > 0 && (
          <View style={styles.featuredSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Featured</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 12 }}>
              {featured.map((dest) => (
                <View key={dest.id} style={styles.featuredCard}>
                  <MaterialCommunityIcons name="map-marker" size={28} color={COLORS.primary} />
                  <Text style={styles.featuredName}>{dest.name}</Text>
                  <Text style={styles.featuredCountry}>{dest.country}</Text>
                  <Text style={styles.featuredPrice}>From KES {(dest.price_from || 0).toLocaleString()}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.gridSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>All Destinations</Text>
            <Text style={styles.resultCount}>{filtered.length} results</Text>
          </View>

          {filtered.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="map-search" size={48} color={COLORS.gray400} />
              <Text style={styles.emptyText}>No destinations found</Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {filtered.map((dest) => (
                <View
                  key={dest.id}
                  style={styles.destCard}
                  accessibilityLabel={`${dest.name}, ${dest.country}. From KES ${(dest.price_from || 0).toLocaleString()}. Rating ${dest.rating || '4.5'}`}
                >
                  <View style={styles.destCardIcon}>
                    <MaterialCommunityIcons name="map-marker" size={32} color={COLORS.primary} />
                  </View>
                  <View style={styles.destCardInfo}>
                    <Text style={styles.destCardName}>{dest.name}</Text>
                    <Text style={styles.destCardCountry}>{dest.country}</Text>
                    <View style={styles.destCardMeta}>
                      <MaterialCommunityIcons name="star" size={14} color="#F59E0B" />
                      <Text style={styles.destCardRating}>{dest.rating || '4.5'} ({dest.review_count || 0})</Text>
                      <Text style={styles.destCardPrice}>From KES {(dest.price_from || 0).toLocaleString()}</Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: { paddingHorizontal: 16, paddingVertical: 16, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.gray100 },
  title: { fontSize: 28, fontWeight: '700', color: COLORS.gray900 },
  searchContainer: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginVertical: 12, paddingHorizontal: 12, backgroundColor: COLORS.white, borderRadius: 12, borderWidth: 1, borderColor: COLORS.gray200 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: COLORS.gray900 },
  categoryContainer: { backgroundColor: COLORS.white },
  categoryContent: { paddingHorizontal: 12, paddingVertical: 12, gap: 8 },
  categoryButton: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: COLORS.gray200, backgroundColor: COLORS.gray50 },
  categoryButtonActive: { borderColor: COLORS.primary, backgroundColor: `${COLORS.primary}10` },
  categoryText: { fontSize: 13, fontWeight: '600', color: COLORS.gray700 },
  categoryTextActive: { color: COLORS.primary },
  featuredSection: { marginVertical: 16, backgroundColor: COLORS.white, paddingVertical: 12 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },
  resultCount: { fontSize: 13, color: COLORS.gray500, fontWeight: '600' },
  featuredCard: { width: 150, backgroundColor: COLORS.gray50, borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: COLORS.gray200 },
  featuredName: { fontSize: 14, fontWeight: '700', color: COLORS.gray900, marginTop: 8, textAlign: 'center' },
  featuredCountry: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  featuredPrice: { fontSize: 12, fontWeight: '600', color: COLORS.primary, marginTop: 6 },
  gridSection: { marginVertical: 16 },
  grid: { paddingHorizontal: 16 },
  destCard: { flexDirection: 'row', backgroundColor: COLORS.white, borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: COLORS.gray100 },
  destCardIcon: { width: 56, height: 56, borderRadius: 12, backgroundColor: `${COLORS.primary}10`, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  destCardInfo: { flex: 1 },
  destCardName: { fontSize: 15, fontWeight: '700', color: COLORS.gray900 },
  destCardCountry: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  destCardMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 4 },
  destCardRating: { fontSize: 12, color: COLORS.gray600, marginRight: 8 },
  destCardPrice: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, fontWeight: '600', color: COLORS.gray700, marginTop: 16 },
});
