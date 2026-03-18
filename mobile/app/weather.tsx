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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';
import {
  WeatherService,
  WeatherForecast,
  TravelAdvisory,
} from '../services/weather';
import { useTheme } from '../contexts/ThemeContext';
import { ErrorFallback } from '../components/ErrorFallback';
import { SkeletonLoader } from '../components/SkeletonLoader';

interface DestinationWeather {
  id: string;
  name: string;
  current: WeatherForecast | null;
  forecast: WeatherForecast[];
  advisories: TravelAdvisory[];
}

const WEATHER_ICONS: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  sunny: 'weather-sunny',
  clear: 'weather-sunny',
  cloudy: 'weather-cloudy',
  partly_cloudy: 'weather-partly-cloudy',
  rainy: 'weather-rainy',
  rain: 'weather-rainy',
  thunderstorm: 'weather-lightning-rainy',
  storm: 'weather-lightning',
  snowy: 'weather-snowy',
  snow: 'weather-snowy',
  foggy: 'weather-fog',
  fog: 'weather-fog',
  windy: 'weather-windy',
  hazy: 'weather-hazy',
};

const WEATHER_COLORS: Record<string, string> = {
  sunny: '#F59E0B',
  clear: '#F59E0B',
  cloudy: '#6B7280',
  partly_cloudy: '#9CA3AF',
  rainy: '#3B82F6',
  rain: '#3B82F6',
  thunderstorm: '#7C3AED',
  storm: '#7C3AED',
  snowy: '#93C5FD',
  snow: '#93C5FD',
  foggy: '#9CA3AF',
  fog: '#9CA3AF',
  windy: '#06B6D4',
  hazy: '#D1D5DB',
};

const SEVERITY_COLORS: Record<string, string> = {
  low: COLORS.info,
  medium: COLORS.warning,
  high: COLORS.error,
  critical: COLORS.error,
};

function getWeatherIcon(condition: string): keyof typeof MaterialCommunityIcons.glyphMap {
  const key = condition.toLowerCase().replace(/\s+/g, '_');
  return WEATHER_ICONS[key] || 'weather-partly-cloudy';
}

function getWeatherColor(condition: string): string {
  const key = condition.toLowerCase().replace(/\s+/g, '_');
  return WEATHER_COLORS[key] || '#6B7280';
}

function getPackRecommendations(forecast: WeatherForecast[]): string[] {
  const recs: string[] = [];
  const hasRain = forecast.some((f) => f.rain_chance > 50);
  const hasHighTemp = forecast.some((f) => f.temp_high > 30);
  const hasLowTemp = forecast.some((f) => f.temp_low < 15);
  const hasHighWind = forecast.some((f) => f.wind_speed > 25);
  const hasHighHumidity = forecast.some((f) => f.humidity > 80);

  if (hasHighTemp) recs.push('Bring sunscreen and a hat');
  if (hasHighTemp) recs.push('Pack light, breathable clothing');
  if (hasRain) recs.push('Pack an umbrella or rain jacket');
  if (hasLowTemp) recs.push('Bring warm layers');
  if (hasHighWind) recs.push('Pack a windbreaker');
  if (hasHighHumidity) recs.push('Bring moisture-wicking clothing');
  if (!hasRain && !hasHighTemp && !hasLowTemp) recs.push('Weather looks mild — dress comfortably');

  return recs;
}

// Placeholder destination IDs for demo
const SAMPLE_DESTINATIONS = [
  { id: '00000000-0000-0000-0000-000000000001', name: 'Nairobi' },
  { id: '00000000-0000-0000-0000-000000000002', name: 'Mombasa' },
  { id: '00000000-0000-0000-0000-000000000003', name: 'Zanzibar' },
];

export default function WeatherScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [destinations, setDestinations] = useState<DestinationWeather[]>([]);
  const [selectedDest, setSelectedDest] = useState<DestinationWeather | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchWeather = useCallback(async () => {
    try {
      setError(null);
      const results = await Promise.all(
        SAMPLE_DESTINATIONS.map(async (dest) => {
          try {
            const [current, forecast, advisories] = await Promise.all([
              WeatherService.getCurrent(dest.id).catch(() => null),
              WeatherService.getForecast(dest.id).catch(() => []),
              WeatherService.getAdvisories(dest.id).catch(() => []),
            ]);
            return {
              id: dest.id,
              name: dest.name,
              current,
              forecast,
              advisories,
            };
          } catch {
            return {
              id: dest.id,
              name: dest.name,
              current: null,
              forecast: [],
              advisories: [],
            };
          }
        })
      );
      setDestinations(results);
      setSelectedDest((prev) => {
        if (prev) return prev;
        return results.length > 0 ? results[0] : null;
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed to load weather';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchWeather();
  }, [fetchWeather]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchWeather();
  }, [fetchWeather]);

  const filteredDestinations = searchQuery
    ? destinations.filter((d) =>
        d.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : destinations;

  const renderDestinationChip = (dest: DestinationWeather) => {
    const isSelected = selectedDest?.id === dest.id;
    return (
      <TouchableOpacity
        key={dest.id}
        style={[styles.destChip, { backgroundColor: theme.card, borderColor: theme.border }, isSelected && styles.destChipActive]}
        onPress={() => setSelectedDest(dest)}
      >
        <Text style={[styles.destChipText, { color: theme.textSecondary }, isSelected && styles.destChipTextActive]}>
          {dest.name}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderCurrentWeather = (dest: DestinationWeather) => {
    if (!dest.current) {
      return (
        <View style={[styles.currentCard, { backgroundColor: theme.card }]}>
          <MaterialCommunityIcons name="weather-cloudy-alert" size={48} color={theme.textSecondary} />
          <Text style={[styles.noDataText, { color: theme.textSecondary }]}>No weather data available for {dest.name}</Text>
        </View>
      );
    }

    const { current } = dest;
    const icon = getWeatherIcon(current.condition);
    const color = getWeatherColor(current.condition);

    return (
      <View style={[styles.currentCard, { backgroundColor: theme.card }]}>
        <Text style={[styles.currentLocation, { color: theme.textSecondary }]}>{dest.name}</Text>
        <View style={styles.currentMain}>
          <MaterialCommunityIcons name={icon} size={64} color={color} />
          <View style={styles.currentTempCol}>
            <Text style={[styles.currentTemp, { color: theme.text }]}>{Math.round(current.temp_high)}</Text>
            <Text style={[styles.currentTempUnit, { color: theme.textSecondary }]}>°C</Text>
          </View>
        </View>
        <Text style={[styles.currentCondition, { color: theme.textSecondary }]}>{current.condition}</Text>
        <Text style={[styles.currentRange, { color: theme.textSecondary }]}>
          H: {Math.round(current.temp_high)}° L: {Math.round(current.temp_low)}°
        </Text>

        <View style={[styles.currentDetails, { borderTopColor: theme.border }]}>
          <View style={styles.currentDetailItem}>
            <MaterialCommunityIcons name="water-percent" size={20} color={COLORS.info} />
            <Text style={[styles.currentDetailLabel, { color: theme.textSecondary }]}>Humidity</Text>
            <Text style={[styles.currentDetailValue, { color: theme.text }]}>{current.humidity}%</Text>
          </View>
          <View style={styles.currentDetailItem}>
            <MaterialCommunityIcons name="weather-windy" size={20} color={theme.textSecondary} />
            <Text style={[styles.currentDetailLabel, { color: theme.textSecondary }]}>Wind</Text>
            <Text style={[styles.currentDetailValue, { color: theme.text }]}>{current.wind_speed} km/h</Text>
          </View>
          <View style={styles.currentDetailItem}>
            <MaterialCommunityIcons name="weather-rainy" size={20} color={COLORS.info} />
            <Text style={[styles.currentDetailLabel, { color: theme.textSecondary }]}>Rain</Text>
            <Text style={[styles.currentDetailValue, { color: theme.text }]}>{current.rain_chance}%</Text>
          </View>
          <View style={styles.currentDetailItem}>
            <MaterialCommunityIcons name="white-balance-sunny" size={20} color={COLORS.accent} />
            <Text style={[styles.currentDetailLabel, { color: theme.textSecondary }]}>UV Index</Text>
            <Text style={[styles.currentDetailValue, { color: theme.text }]}>
              {current.temp_high > 30 ? 'High' : current.temp_high > 25 ? 'Moderate' : 'Low'}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderForecast = (dest: DestinationWeather) => {
    if (dest.forecast.length === 0) return null;

    const fiveDays = dest.forecast.slice(0, 5);

    return (
      <View style={styles.forecastSection}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>5-Day Forecast</Text>
        <View style={[styles.forecastRow, { backgroundColor: theme.card }]}>
          {fiveDays.map((day, idx) => {
            const icon = getWeatherIcon(day.condition);
            const color = getWeatherColor(day.condition);
            const dateStr = day.date
              ? new Date(day.date).toLocaleDateString('en', { weekday: 'short' })
              : `Day ${idx + 1}`;

            return (
              <View key={idx} style={styles.forecastDay}>
                <Text style={[styles.forecastDayLabel, { color: theme.textSecondary }]}>{dateStr}</Text>
                <MaterialCommunityIcons name={icon} size={28} color={color} />
                <Text style={[styles.forecastHigh, { color: theme.text }]}>{Math.round(day.temp_high)}°</Text>
                <Text style={[styles.forecastLow, { color: theme.textSecondary }]}>{Math.round(day.temp_low)}°</Text>
                {day.rain_chance > 30 && (
                  <View style={styles.forecastRainBadge}>
                    <Text style={styles.forecastRainText}>{day.rain_chance}%</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  const renderAdvisories = (dest: DestinationWeather) => {
    if (dest.advisories.length === 0) return null;

    return (
      <View style={styles.advisorySection}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Travel Advisories</Text>
        {dest.advisories.map((advisory) => {
          const severityColor = SEVERITY_COLORS[advisory.severity] || COLORS.info;
          return (
            <View key={advisory.id} style={[styles.advisoryCard, { borderLeftColor: severityColor, borderLeftWidth: 3, backgroundColor: theme.card }]}>
              <View style={styles.advisoryHeader}>
                <MaterialCommunityIcons name="alert-circle" size={18} color={severityColor} />
                <Text style={[styles.advisoryTitle, { color: theme.text }]}>{advisory.title}</Text>
                <View style={[styles.severityBadge, { backgroundColor: `${severityColor}15` }]}>
                  <Text style={[styles.severityText, { color: severityColor }]}>
                    {(advisory.severity ?? '').toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text style={[styles.advisoryDescription, { color: theme.textSecondary }]}>{advisory.description}</Text>
            </View>
          );
        })}
      </View>
    );
  };

  const renderPackRecommendations = (dest: DestinationWeather) => {
    if (dest.forecast.length === 0) return null;

    const recs = getPackRecommendations(dest.forecast);

    return (
      <View style={styles.packSection}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Packing Suggestions</Text>
        <View style={[styles.packCard, { backgroundColor: theme.card }]}>
          {recs.map((rec, idx) => (
            <View key={idx} style={styles.packRow}>
              <MaterialCommunityIcons name="check-circle" size={18} color={COLORS.success} />
              <Text style={[styles.packText, { color: theme.textSecondary }]}>{rec}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  const header = (
    <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
      <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
        <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
      </TouchableOpacity>
      <Text style={[styles.title, { color: theme.text }]}>Weather</Text>
      <View style={{ width: 40 }} />
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        {header}
        <View style={{ padding: 16 }}>
          <SkeletonLoader width="100%" height={200} borderRadius={16} />
          <View style={{ marginTop: 16 }}>
            <SkeletonLoader width="100%" height={100} borderRadius={12} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (error && destinations.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        {header}
        <ErrorFallback
          message={error}
          onRetry={() => {
            setLoading(true);
            fetchWeather();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {header}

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

          {/* Destination chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.destChipRow}
          >
            {filteredDestinations.map(renderDestinationChip)}
          </ScrollView>

          {/* Selected destination weather */}
          {selectedDest && (
            <View style={styles.weatherContent}>
              {renderCurrentWeather(selectedDest)}
              {renderForecast(selectedDest)}
              {renderAdvisories(selectedDest)}
              {renderPackRecommendations(selectedDest)}
            </View>
          )}

          {!selectedDest && destinations.length === 0 && (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="weather-cloudy-alert" size={48} color={theme.textSecondary} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No destinations saved</Text>
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                Add destinations to see their weather forecasts
              </Text>
            </View>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { justifyContent: 'center', alignItems: 'center' },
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
  weatherContent: { paddingHorizontal: 16 },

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

  // Destination chips
  destChipRow: { paddingHorizontal: 16, gap: 8, marginBottom: 12 },
  destChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  destChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  destChipText: { fontSize: 14, fontWeight: '600' },
  destChipTextActive: { color: COLORS.white },

  // Section title
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12 },

  // Current weather
  currentCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    alignItems: 'center',
    ...SHADOWS.small,
  },
  currentLocation: { fontSize: 16, fontWeight: '600', marginBottom: 8 },
  currentMain: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 8 },
  currentTempCol: { flexDirection: 'row', alignItems: 'flex-start' },
  currentTemp: { fontSize: 56, fontWeight: '700' },
  currentTempUnit: { fontSize: 20, fontWeight: '600', marginTop: 8 },
  currentCondition: { fontSize: 16, marginBottom: 4 },
  currentRange: { fontSize: 14, marginBottom: 16 },
  currentDetails: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    paddingTop: 16,
    borderTopWidth: 1,
  },
  currentDetailItem: { alignItems: 'center', gap: 4 },
  currentDetailLabel: { fontSize: 11 },
  currentDetailValue: { fontSize: 13, fontWeight: '700' },
  noDataText: { fontSize: 14, marginTop: 12, textAlign: 'center' },

  // Forecast
  forecastSection: { marginBottom: 16 },
  forecastRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 12,
    padding: 12,
    ...SHADOWS.small,
  },
  forecastDay: { alignItems: 'center', flex: 1, gap: 4 },
  forecastDayLabel: { fontSize: 12, fontWeight: '600' },
  forecastHigh: { fontSize: 14, fontWeight: '700' },
  forecastLow: { fontSize: 12 },
  forecastRainBadge: {
    backgroundColor: `${COLORS.info}15`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  forecastRainText: { fontSize: 10, color: COLORS.info, fontWeight: '600' },

  // Advisories
  advisorySection: { marginBottom: 16 },
  advisoryCard: {
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
    ...SHADOWS.small,
  },
  advisoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  advisoryTitle: { flex: 1, fontSize: 14, fontWeight: '700' },
  severityBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  severityText: { fontSize: 10, fontWeight: '700' },
  advisoryDescription: { fontSize: 13, lineHeight: 19 },

  // Pack recommendations
  packSection: { marginBottom: 16 },
  packCard: {
    borderRadius: 12,
    padding: 16,
    ...SHADOWS.small,
  },
  packRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  packText: { fontSize: 14, flex: 1 },

  // Error / Empty
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: 16, fontWeight: '600', marginTop: 16 },
  emptySubtitle: { fontSize: 13, marginTop: 4, textAlign: 'center' },
});
