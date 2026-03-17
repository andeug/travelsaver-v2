import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';
import { useTheme } from '../contexts/ThemeContext';
import {
  DestinationsService,
  Destination,
} from '../services/destinations';

// ── Helpers ─────────────────────────────────────────────────────────────────

const MAX_COMPARE = 3;

interface CompareMetric {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  getValue: (d: Destination) => string;
  getNumeric: (d: Destination) => number;
  lowerIsBetter?: boolean;
}

const COMPARE_METRICS: CompareMetric[] = [
  {
    label: 'Price From',
    icon: 'cash',
    getValue: (d) => `KES ${(d.price_from || 0).toLocaleString()}`,
    getNumeric: (d) => d.price_from || 0,
    lowerIsBetter: true,
  },
  {
    label: 'Rating',
    icon: 'star',
    getValue: (d) => `${(d.rating || 0).toFixed(1)} / 5`,
    getNumeric: (d) => d.rating || 0,
  },
  {
    label: 'Safety Score',
    icon: 'shield-check',
    getValue: (d) => `${d.safety_score ?? 0}/10`,
    getNumeric: (d) => d.safety_score ?? 0,
  },
  {
    label: 'Visa Required',
    icon: 'passport',
    getValue: (d) => (d.visa_required ? 'Yes' : 'No'),
    getNumeric: (d) => (d.visa_required ? 0 : 1), // no visa is better
  },
  {
    label: 'Best Season',
    icon: 'weather-sunny',
    getValue: (d) => d.best_season || 'N/A',
    getNumeric: () => 0,
  },
  {
    label: 'Reviews',
    icon: 'message-text',
    getValue: (d) => String(d.review_count || 0),
    getNumeric: (d) => d.review_count || 0,
  },
];

function findBestIdx(
  destinations: Destination[],
  metric: CompareMetric
): number {
  if (destinations.length === 0) return -1;
  let bestIdx = 0;
  let bestVal = metric.getNumeric(destinations[0]);
  for (let i = 1; i < destinations.length; i++) {
    const val = metric.getNumeric(destinations[i]);
    const isBetter = metric.lowerIsBetter ? val < bestVal : val > bestVal;
    if (isBetter) {
      bestIdx = i;
      bestVal = val;
    }
  }
  return bestIdx;
}

function overallBest(destinations: Destination[]): number {
  if (destinations.length === 0) return -1;
  // Simple scoring: price (lower = better, weighted), rating, safety
  const scores = destinations.map((d) => {
    const priceScore = d.price_from > 0 ? 100000 / d.price_from : 0;
    return priceScore + (d.rating || 0) * 10 + (d.safety_score ?? 0) * 5;
  });
  let bestIdx = 0;
  for (let i = 1; i < scores.length; i++) {
    if (scores[i] > scores[bestIdx]) bestIdx = i;
  }
  return bestIdx;
}

// ── Fake price history for demo ─────────────────────────────────────────────

function generatePriceHistory(basePrice: number): number[] {
  const months = 6;
  const points: number[] = [];
  let price = basePrice;
  for (let i = 0; i < months; i++) {
    const change = (Math.random() - 0.5) * basePrice * 0.1;
    price = Math.max(basePrice * 0.7, price + change);
    points.push(Math.round(price));
  }
  return points;
}

// ── Component ───────────────────────────────────────────────────────────────

export default function CompareScreen() {
  const { theme } = useTheme();
  const router = useRouter();

  const [selected, setSelected] = useState<Destination[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Destination[]>([]);
  const [searching, setSearching] = useState(false);

  const doSearch = useCallback(async (query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await DestinationsService.list({ search: query, limit: 10 });
      setSearchResults(res.destinations ?? []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => doSearch(searchQuery), 400);
    return () => clearTimeout(timeout);
  }, [searchQuery, doSearch]);

  const addDestination = (dest: Destination) => {
    if (selected.length >= MAX_COMPARE) return;
    if (selected.some((d) => d.id === dest.id)) return;
    setSelected((prev) => [...prev, dest]);
    setShowSearch(false);
    setSearchQuery('');
    setSearchResults([]);
  };

  const removeDestination = (id: string) => {
    setSelected((prev) => prev.filter((d) => d.id !== id));
  };

  const bestIdx = overallBest(selected);

  // ── Render ────────────────────────────────────────────────────────────────

  const renderSearchPanel = () => (
    <View style={[styles.searchPanel, { backgroundColor: theme.background }]}>
      <View style={[styles.searchBar, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <MaterialCommunityIcons name="magnify" size={20} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="Search destinations..."
          placeholderTextColor={theme.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoFocus
        />
        <TouchableOpacity onPress={() => { setShowSearch(false); setSearchQuery(''); }}>
          <MaterialCommunityIcons name="close" size={20} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      {searching && <ActivityIndicator size="small" color={theme.primary} style={{ marginTop: 16 }} />}

      <FlatList
        data={searchResults}
        keyExtractor={(item) => item.id}
        style={{ marginTop: 8 }}
        renderItem={({ item }) => {
          const alreadyAdded = selected.some((s) => s.id === item.id);
          return (
            <TouchableOpacity
              style={[styles.searchResultRow, { backgroundColor: theme.card, borderColor: theme.border }]}
              onPress={() => addDestination(item)}
              disabled={alreadyAdded}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.searchResultName, { color: theme.text }]}>{item.name}</Text>
                <Text style={[styles.searchResultCountry, { color: theme.textSecondary }]}>
                  {item.country} {item.price_from > 0 ? `\u00B7 KES ${item.price_from.toLocaleString()}` : ''}
                </Text>
              </View>
              {alreadyAdded ? (
                <MaterialCommunityIcons name="check-circle" size={22} color={theme.success} />
              ) : (
                <MaterialCommunityIcons name="plus-circle-outline" size={22} color={theme.primary} />
              )}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          searchQuery.trim() && !searching ? (
            <Text style={[styles.noResults, { color: theme.textSecondary }]}>No destinations found</Text>
          ) : null
        }
      />
    </View>
  );

  const renderMiniChart = (dest: Destination) => {
    const prices = generatePriceHistory(dest.price_from || 10000);
    const maxP = Math.max(...prices);
    const minP = Math.min(...prices);
    const range = maxP - minP || 1;
    const barWidth = 8;

    return (
      <View style={styles.miniChart}>
        <Text style={[styles.miniChartLabel, { color: theme.textSecondary }]}>6-mo price trend</Text>
        <View style={styles.miniChartBars}>
          {prices.map((p, i) => {
            const height = 8 + ((p - minP) / range) * 24;
            const isLast = i === prices.length - 1;
            return (
              <View
                key={i}
                style={{
                  width: barWidth,
                  height,
                  borderRadius: 3,
                  backgroundColor: isLast ? theme.primary : `${theme.primary}60`,
                }}
              />
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Compare Destinations</Text>
        <View style={{ width: 40 }} />
      </View>

      {showSearch ? (
        renderSearchPanel()
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
          {/* Selected destinations */}
          <View style={styles.selectedRow}>
            {selected.map((dest, idx) => (
              <View
                key={dest.id}
                style={[
                  styles.selectedCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                  idx === bestIdx && selected.length > 1 && styles.bestCard,
                ]}
              >
                {idx === bestIdx && selected.length > 1 && (
                  <View style={styles.bestBadge}>
                    <MaterialCommunityIcons name="trophy" size={12} color="#FFFFFF" />
                    <Text style={styles.bestBadgeText}>Best Deal</Text>
                  </View>
                )}
                <TouchableOpacity
                  style={styles.removeBtn}
                  onPress={() => removeDestination(dest.id)}
                >
                  <MaterialCommunityIcons name="close-circle" size={20} color={theme.error} />
                </TouchableOpacity>
                <MaterialCommunityIcons name="map-marker" size={28} color={theme.primary} />
                <Text style={[styles.selectedName, { color: theme.text }]} numberOfLines={1}>
                  {dest.name}
                </Text>
                <Text style={[styles.selectedCountry, { color: theme.textSecondary }]} numberOfLines={1}>
                  {dest.country}
                </Text>
                {renderMiniChart(dest)}
              </View>
            ))}

            {selected.length < MAX_COMPARE && (
              <TouchableOpacity
                style={[styles.addSlot, { borderColor: theme.border }]}
                onPress={() => setShowSearch(true)}
              >
                <MaterialCommunityIcons name="plus" size={28} color={theme.primary} />
                <Text style={[styles.addSlotText, { color: theme.primary }]}>Add</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Comparison table */}
          {selected.length >= 2 && (
            <View style={[styles.tableContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Side-by-Side Comparison</Text>

              {/* Table header */}
              <View style={[styles.tableRow, styles.tableHeaderRow, { borderColor: theme.border }]}>
                <View style={styles.tableLabel} />
                {selected.map((d) => (
                  <View key={d.id} style={styles.tableCell}>
                    <Text style={[styles.tableHeaderText, { color: theme.primary }]} numberOfLines={1}>
                      {d.name}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Metric rows */}
              {COMPARE_METRICS.map((metric) => {
                const bestMetricIdx = findBestIdx(selected, metric);
                return (
                  <View key={metric.label} style={[styles.tableRow, { borderColor: theme.border }]}>
                    <View style={styles.tableLabel}>
                      <MaterialCommunityIcons
                        name={metric.icon}
                        size={16}
                        color={theme.textSecondary}
                      />
                      <Text style={[styles.tableLabelText, { color: theme.textSecondary }]}>
                        {metric.label}
                      </Text>
                    </View>
                    {selected.map((d, dIdx) => (
                      <View key={d.id} style={styles.tableCell}>
                        <Text
                          style={[
                            styles.tableCellText,
                            { color: theme.text },
                            dIdx === bestMetricIdx &&
                              metric.label !== 'Best Season' && {
                                color: theme.success,
                                fontWeight: '700',
                              },
                          ]}
                        >
                          {metric.getValue(d)}
                        </Text>
                      </View>
                    ))}
                  </View>
                );
              })}
            </View>
          )}

          {selected.length < 2 && (
            <View style={styles.hintContainer}>
              <MaterialCommunityIcons name="compare-horizontal" size={48} color={theme.textSecondary} />
              <Text style={[styles.hintTitle, { color: theme.text }]}>Compare Destinations</Text>
              <Text style={[styles.hintText, { color: theme.textSecondary }]}>
                Add at least 2 destinations to see a side-by-side comparison of prices, ratings, safety and more.
              </Text>
            </View>
          )}

          {/* Book winner */}
          {selected.length >= 2 && bestIdx >= 0 && (
            <TouchableOpacity
              style={[styles.bookBtn, { backgroundColor: theme.primary }]}
              onPress={() =>
                router.push({
                  pathname: '/booking/[id]' as const,
                  params: { id: selected[bestIdx].id },
                })
              }
            >
              <MaterialCommunityIcons name="trophy" size={20} color="#FFFFFF" />
              <Text style={styles.bookBtnText}>
                Book {selected[bestIdx].name}
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700' },

  // Selected row
  selectedRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 10,
  },
  selectedCard: {
    flex: 1,
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    position: 'relative',
    ...SHADOWS.small,
  },
  bestCard: {
    borderColor: COLORS.accent,
    borderWidth: 2,
  },
  bestBadge: {
    position: 'absolute',
    top: -10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  bestBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  removeBtn: { position: 'absolute', top: 6, right: 6, zIndex: 1 },
  selectedName: { fontSize: 14, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  selectedCountry: { fontSize: 12, marginTop: 2 },
  addSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    minHeight: 120,
  },
  addSlotText: { fontSize: 13, fontWeight: '600', marginTop: 4 },

  // Mini chart
  miniChart: { marginTop: 8, alignItems: 'center', width: '100%' },
  miniChartLabel: { fontSize: 10, marginBottom: 4 },
  miniChartBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 32 },

  // Table
  tableContainer: {
    marginHorizontal: 16,
    marginTop: 20,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', padding: 14, paddingBottom: 0 },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    minHeight: 44,
    alignItems: 'center',
  },
  tableHeaderRow: { paddingTop: 4 },
  tableLabel: {
    width: 110,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  tableLabelText: { fontSize: 12, fontWeight: '500' },
  tableCell: { flex: 1, paddingHorizontal: 8, paddingVertical: 10, alignItems: 'center' },
  tableHeaderText: { fontSize: 13, fontWeight: '700' },
  tableCellText: { fontSize: 13, textAlign: 'center' },

  // Hint
  hintContainer: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 32 },
  hintTitle: { fontSize: 18, fontWeight: '700', marginTop: 16 },
  hintText: { fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20 },

  // Book button
  bookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 20,
    paddingVertical: 14,
    borderRadius: 12,
  },
  bookBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  // Search panel
  searchPanel: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15 },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 6,
  },
  searchResultName: { fontSize: 15, fontWeight: '600' },
  searchResultCountry: { fontSize: 12, marginTop: 2 },
  noResults: { textAlign: 'center', marginTop: 24, fontSize: 14 },
});
