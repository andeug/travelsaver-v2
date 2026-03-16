import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../../constants/colors';
import { DestinationCard } from '../../components/DestinationCard';

const CATEGORIES = [
  'All',
  'Beach',
  'Mountain',
  'City',
  'Adventure',
  'Cultural',
];

const mockDestinations = [
  {
    id: '1',
    name: 'Bali Beach',
    country: 'Indonesia',
    image: 'https://images.unsplash.com/photo-1537225228614-b4fad34a0b19?w=400',
    rating: 4.8,
    reviewCount: 324,
    price: 120,
    category: 'Beach',
  },
  {
    id: '2',
    name: 'Santorini',
    country: 'Greece',
    image: 'https://images.unsplash.com/photo-1570077189670-e3a8d69ac5ff?w=400',
    rating: 4.9,
    reviewCount: 512,
    price: 180,
    category: 'Beach',
  },
  {
    id: '3',
    name: 'Tokyo City',
    country: 'Japan',
    image: 'https://images.unsplash.com/photo-1540959375944-7049f642e9a5?w=400',
    rating: 4.7,
    reviewCount: 648,
    price: 150,
    category: 'City',
  },
  {
    id: '4',
    name: 'Swiss Alps',
    country: 'Switzerland',
    image: 'https://images.unsplash.com/photo-1531366936337-7793a6dc0e49?w=400',
    rating: 4.9,
    reviewCount: 401,
    price: 200,
    category: 'Mountain',
  },
  {
    id: '5',
    name: 'New York',
    country: 'USA',
    image: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?w=400',
    rating: 4.6,
    reviewCount: 892,
    price: 160,
    category: 'City',
  },
  {
    id: '6',
    name: 'Machu Picchu',
    country: 'Peru',
    image: 'https://images.unsplash.com/photo-1587595431973-160763adfbe4?w=400',
    rating: 4.9,
    reviewCount: 756,
    price: 140,
    category: 'Adventure',
  },
];

export default function DestinationsScreen() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const filteredDestinations = mockDestinations.filter((dest) => {
    const matchesSearch =
      dest.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      dest.country.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory =
      selectedCategory === 'All' || dest.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Destinations</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <MaterialCommunityIcons
            name="magnify"
            size={20}
            color={COLORS.gray500}
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Search destinations..."
            placeholderTextColor={COLORS.gray400}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <MaterialCommunityIcons
                name="close"
                size={20}
                color={COLORS.gray500}
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Category Filter */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.categoryContainer}
          contentContainerStyle={styles.categoryContent}
        >
          {CATEGORIES.map((category) => (
            <TouchableOpacity
              key={category}
              style={[
                styles.categoryButton,
                selectedCategory === category &&
                styles.categoryButtonActive,
              ]}
              onPress={() => setSelectedCategory(category)}
            >
              <Text
                style={[
                  styles.categoryText,
                  selectedCategory === category &&
                  styles.categoryTextActive,
                ]}
              >
                {category}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Featured Destinations Horizontal Scroll */}
        {selectedCategory === 'All' && (
          <View style={styles.featuredSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Featured</Text>
              <TouchableOpacity>
                <Text style={styles.seeAllLink}>See all</Text>
              </TouchableOpacity>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalScroll}
            >
              {mockDestinations.slice(0, 3).map((dest) => (
                <TouchableOpacity
                  key={dest.id}
                  onPress={() => router.push(`/destination/${dest.id}`)}
                  activeOpacity={0.7}
                >
                  <DestinationCard {...dest} compact />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* All Destinations Grid */}
        <View style={styles.gridSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>All Destinations</Text>
            <Text style={styles.resultCount}>
              {filteredDestinations.length} results
            </Text>
          </View>

          {filteredDestinations.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons
                name="map-search"
                size={48}
                color={COLORS.gray400}
              />
              <Text style={styles.emptyText}>No destinations found</Text>
              <Text style={styles.emptySubtext}>
                Try adjusting your search
              </Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {filteredDestinations.map((dest) => (
                <View key={dest.id} style={styles.gridItem}>
                  <DestinationCard
                    {...dest}
                    onPress={() => router.push(`/destination/${dest.id}`)}
                  />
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
  container: {
    flex: 1,
    backgroundColor: COLORS.gray50,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.gray900,
  },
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
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.gray900,
  },
  categoryContainer: {
    backgroundColor: COLORS.white,
  },
  categoryContent: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  categoryButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.gray50,
  },
  categoryButtonActive: {
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}10`,
  },
  categoryText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.gray700,
  },
  categoryTextActive: {
    color: COLORS.primary,
  },
  featuredSection: {
    marginVertical: 16,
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
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  seeAllLink: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '600',
  },
  resultCount: {
    fontSize: 13,
    color: COLORS.gray500,
    fontWeight: '600',
  },
  horizontalScroll: {
    paddingHorizontal: 8,
  },
  gridSection: {
    marginVertical: 16,
  },
  grid: {
    paddingHorizontal: 12,
    gap: 8,
  },
  gridItem: {
    marginVertical: 4,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.gray700,
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: COLORS.gray500,
    marginTop: 8,
  },
});
