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
import { CurrencyService, ExchangeRates, ConversionResult } from '../services/currency';
import { useTheme } from '../contexts/ThemeContext';

const CURRENCIES = [
  { code: 'KES', name: 'Kenyan Shilling', flag: 'KE' },
  { code: 'USD', name: 'US Dollar', flag: 'US' },
  { code: 'EUR', name: 'Euro', flag: 'EU' },
  { code: 'GBP', name: 'British Pound', flag: 'GB' },
  { code: 'TZS', name: 'Tanzanian Shilling', flag: 'TZ' },
  { code: 'UGX', name: 'Ugandan Shilling', flag: 'UG' },
  { code: 'ZAR', name: 'South African Rand', flag: 'ZA' },
  { code: 'RWF', name: 'Rwandan Franc', flag: 'RW' },
  { code: 'ETB', name: 'Ethiopian Birr', flag: 'ET' },
  { code: 'NGN', name: 'Nigerian Naira', flag: 'NG' },
];

type TabKey = 'converter' | 'rates' | 'alerts';

export default function CurrencyScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>('converter');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Converter
  const [amount, setAmount] = useState('1000');
  const [fromCurrency, setFromCurrency] = useState('KES');
  const [toCurrency, setToCurrency] = useState('USD');
  const [conversionResult, setConversionResult] = useState<ConversionResult | null>(null);
  const [converting, setConverting] = useState(false);
  const [showFromPicker, setShowFromPicker] = useState(false);
  const [showToPicker, setShowToPicker] = useState(false);

  // Rates
  const [rates, setRates] = useState<ExchangeRates | null>(null);
  const [favorites, setFavorites] = useState<string[]>(['USD', 'EUR', 'GBP', 'TZS']);

  // Alerts
  const [alertFrom, setAlertFrom] = useState('KES');
  const [alertTo, setAlertTo] = useState('USD');
  const [alertTarget, setAlertTarget] = useState('');
  const [alertDirection, setAlertDirection] = useState<'above' | 'below'>('below');
  const [submittingAlert, setSubmittingAlert] = useState(false);

  const fetchRates = useCallback(async () => {
    try {
      setError(null);
      const data = await CurrencyService.getRates('KES');
      setRates(data);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed to load rates';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchRates();
  }, [fetchRates]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchRates();
  }, [fetchRates]);

  const handleConvert = async () => {
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }
    setConverting(true);
    try {
      const result = await CurrencyService.convert(fromCurrency, toCurrency, numAmount);
      setConversionResult(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Conversion failed';
      Alert.alert('Error', message);
    } finally {
      setConverting(false);
    }
  };

  const handleSwapCurrencies = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
    setConversionResult(null);
  };

  const toggleFavorite = (code: string) => {
    setFavorites((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleSetAlert = async () => {
    const target = parseFloat(alertTarget);
    if (isNaN(target) || target <= 0) {
      Alert.alert('Error', 'Please enter a valid target rate');
      return;
    }
    setSubmittingAlert(true);
    try {
      await CurrencyService.setAlert({
        from_currency: alertFrom,
        to_currency: alertTo,
        target_rate: target,
        direction: alertDirection,
      });
      Alert.alert('Success', `Alert set! We will notify you when ${alertFrom}/${alertTo} goes ${alertDirection} ${target}`);
      setAlertTarget('');
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed to set alert';
      Alert.alert('Error', message);
    } finally {
      setSubmittingAlert(false);
    }
  };

  const renderTabs = () => (
    <View style={[styles.tabs, { backgroundColor: theme.card }]}>
      {(['converter', 'rates', 'alerts'] as TabKey[]).map((tab) => (
        <TouchableOpacity
          key={tab}
          style={[styles.tab, activeTab === tab && styles.tabActive]}
          onPress={() => setActiveTab(tab)}
        >
          <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderCurrencyPicker = (
    selected: string,
    onSelect: (code: string) => void,
    onClose: () => void
  ) => (
    <View style={styles.pickerOverlay}>
      <View style={[styles.pickerCard, { backgroundColor: theme.card }]}>
        <View style={styles.pickerHeader}>
          <Text style={styles.pickerTitle}>Select Currency</Text>
          <TouchableOpacity onPress={onClose}>
            <MaterialCommunityIcons name="close" size={24} color={COLORS.gray700} />
          </TouchableOpacity>
        </View>
        <ScrollView style={styles.pickerList}>
          {CURRENCIES.map((cur) => (
            <TouchableOpacity
              key={cur.code}
              style={[
                styles.pickerItem,
                selected === cur.code && styles.pickerItemSelected,
              ]}
              onPress={() => {
                onSelect(cur.code);
                onClose();
              }}
            >
              <Text style={styles.pickerCode}>{cur.code}</Text>
              <Text style={styles.pickerName}>{cur.name}</Text>
              {selected === cur.code && (
                <MaterialCommunityIcons name="check" size={20} color={COLORS.primary} />
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </View>
  );

  const renderConverter = () => (
    <View>
      <View style={[styles.converterCard, { backgroundColor: theme.card }]}>
        <Text style={styles.converterLabel}>Amount</Text>
        <TextInput
          style={styles.converterInput}
          value={amount}
          onChangeText={(text) => {
            setAmount(text);
            setConversionResult(null);
          }}
          keyboardType="numeric"
          placeholder="Enter amount"
          placeholderTextColor={COLORS.gray400}
        />

        <View style={styles.currencyRow}>
          <TouchableOpacity
            style={styles.currencySelector}
            onPress={() => setShowFromPicker(true)}
          >
            <Text style={styles.currencyCode}>{fromCurrency}</Text>
            <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.gray500} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.swapButton} onPress={handleSwapCurrencies}>
            <MaterialCommunityIcons name="swap-horizontal" size={24} color={COLORS.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.currencySelector}
            onPress={() => setShowToPicker(true)}
          >
            <Text style={styles.currencyCode}>{toCurrency}</Text>
            <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.gray500} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.convertButton}
          onPress={handleConvert}
          disabled={converting}
        >
          {converting ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.convertButtonText}>Convert</Text>
          )}
        </TouchableOpacity>

        {conversionResult && (
          <View style={styles.resultContainer}>
            <Text style={styles.resultAmount}>
              {conversionResult.from} {conversionResult.amount.toLocaleString()}
            </Text>
            <MaterialCommunityIcons name="equal" size={20} color={COLORS.gray400} />
            <Text style={styles.resultConverted}>
              {conversionResult.to} {conversionResult.converted.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
            <Text style={styles.resultRate}>
              Rate: 1 {conversionResult.from} = {conversionResult.rate.toFixed(6)} {conversionResult.to}
            </Text>
          </View>
        )}
      </View>

      {/* Historical chart placeholder */}
      <View style={[styles.chartCard, { backgroundColor: theme.card }]}>
        <Text style={styles.chartTitle}>
          {fromCurrency}/{toCurrency} Rate History
        </Text>
        <View style={styles.chartPlaceholder}>
          <View style={styles.chartLine}>
            {[40, 55, 45, 60, 50, 65, 58, 70, 62, 75].map((h, i) => (
              <View key={i} style={[styles.chartBar, { height: h }]} />
            ))}
          </View>
          <Text style={styles.chartNote}>30-day trend</Text>
        </View>
      </View>
    </View>
  );

  const renderRates = () => {
    if (!rates) {
      return (
        <View style={styles.emptyState}>
          <MaterialCommunityIcons name="currency-usd-off" size={48} color={COLORS.gray400} />
          <Text style={styles.emptyTitle}>No rates available</Text>
          <Text style={styles.emptySubtitle}>Exchange rates could not be loaded</Text>
        </View>
      );
    }

    const favoriteRates = Object.entries(rates.rates).filter(([code]) =>
      favorites.includes(code)
    );
    const otherRates = Object.entries(rates.rates).filter(
      ([code]) => !favorites.includes(code)
    );

    return (
      <View>
        <View style={styles.ratesHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Live Rates</Text>
          {rates.updated_at && (
            <Text style={styles.ratesUpdated}>
              Updated {new Date(rates.updated_at).toLocaleTimeString()}
            </Text>
          )}
        </View>
        <Text style={styles.ratesBase}>Base: {rates.base}</Text>

        {favoriteRates.length > 0 && (
          <View style={styles.ratesSection}>
            <Text style={styles.ratesSectionLabel}>Favorites</Text>
            {favoriteRates.map(([code, rate]) => (
              <View key={code} style={[styles.rateRow, { backgroundColor: theme.card }]}>
                <TouchableOpacity onPress={() => toggleFavorite(code)}>
                  <MaterialCommunityIcons name="star" size={20} color={COLORS.accent} />
                </TouchableOpacity>
                <Text style={styles.rateCode}>{code}</Text>
                <Text style={styles.rateName}>
                  {CURRENCIES.find((c) => c.code === code)?.name || code}
                </Text>
                <Text style={styles.rateValue}>{rate.toFixed(4)}</Text>
              </View>
            ))}
          </View>
        )}

        {otherRates.length > 0 && (
          <View style={styles.ratesSection}>
            <Text style={styles.ratesSectionLabel}>All Currencies</Text>
            {otherRates.map(([code, rate]) => (
              <View key={code} style={[styles.rateRow, { backgroundColor: theme.card }]}>
                <TouchableOpacity onPress={() => toggleFavorite(code)}>
                  <MaterialCommunityIcons name="star-outline" size={20} color={COLORS.gray300} />
                </TouchableOpacity>
                <Text style={styles.rateCode}>{code}</Text>
                <Text style={styles.rateName}>
                  {CURRENCIES.find((c) => c.code === code)?.name || code}
                </Text>
                <Text style={styles.rateValue}>{rate.toFixed(4)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  const renderAlerts = () => (
    <View>
      <Text style={[styles.sectionTitle, { color: theme.text }]}>Rate Alerts</Text>
      <Text style={styles.alertSubtext}>
        Get notified when an exchange rate reaches your target.
      </Text>

      <View style={[styles.alertForm, { backgroundColor: theme.card }]}>
        <View style={styles.alertPairRow}>
          <View style={styles.alertPairCol}>
            <Text style={styles.alertLabel}>From</Text>
            <TouchableOpacity style={styles.alertCurrencyBtn}>
              <Text style={styles.alertCurrencyText}>{alertFrom}</Text>
            </TouchableOpacity>
          </View>
          <MaterialCommunityIcons
            name="arrow-right"
            size={20}
            color={COLORS.gray400}
            style={{ marginTop: 24 }}
          />
          <View style={styles.alertPairCol}>
            <Text style={styles.alertLabel}>To</Text>
            <TouchableOpacity style={styles.alertCurrencyBtn}>
              <Text style={styles.alertCurrencyText}>{alertTo}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.alertLabel}>Target Rate</Text>
        <TextInput
          style={styles.input}
          value={alertTarget}
          onChangeText={setAlertTarget}
          keyboardType="numeric"
          placeholder="e.g. 0.0075"
          placeholderTextColor={COLORS.gray400}
        />

        <Text style={styles.alertLabel}>Notify when rate goes</Text>
        <View style={styles.alertDirectionRow}>
          <TouchableOpacity
            style={[
              styles.alertDirectionBtn,
              alertDirection === 'above' && styles.alertDirectionActive,
            ]}
            onPress={() => setAlertDirection('above')}
          >
            <MaterialCommunityIcons
              name="trending-up"
              size={18}
              color={alertDirection === 'above' ? COLORS.white : COLORS.gray600}
            />
            <Text
              style={[
                styles.alertDirectionText,
                alertDirection === 'above' && styles.alertDirectionTextActive,
              ]}
            >
              Above
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.alertDirectionBtn,
              alertDirection === 'below' && styles.alertDirectionActive,
            ]}
            onPress={() => setAlertDirection('below')}
          >
            <MaterialCommunityIcons
              name="trending-down"
              size={18}
              color={alertDirection === 'below' ? COLORS.white : COLORS.gray600}
            />
            <Text
              style={[
                styles.alertDirectionText,
                alertDirection === 'below' && styles.alertDirectionTextActive,
              ]}
            >
              Below
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.submitButton}
          onPress={handleSetAlert}
          disabled={submittingAlert}
        >
          {submittingAlert ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.submitButtonText}>Set Alert</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderContent = () => {
    if (loading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      );
    }

    if (error && activeTab === 'rates') {
      return (
        <View style={[styles.errorContainer, { backgroundColor: theme.background }]}>
          <MaterialCommunityIcons name="alert-circle-outline" size={48} color={COLORS.error} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchRates}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    switch (activeTab) {
      case 'converter':
        return renderConverter();
      case 'rates':
        return renderRates();
      case 'alerts':
        return renderAlerts();
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.gray900} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Currency Exchange</Text>
        <View style={{ width: 40 }} />
      </View>

      {renderTabs()}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {renderContent()}
        <View style={{ height: 32 }} />
      </ScrollView>

      {showFromPicker &&
        renderCurrencyPicker(fromCurrency, setFromCurrency, () => setShowFromPicker(false))}
      {showToPicker &&
        renderCurrencyPicker(toCurrency, setToCurrency, () => setShowToPicker(false))}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  backButton: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: COLORS.gray900 },
  content: { padding: 16 },

  // Tabs
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.gray100,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: '600', color: COLORS.gray600 },
  tabTextActive: { color: COLORS.white },

  // Section
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900, marginBottom: 8 },

  // Converter
  converterCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    ...SHADOWS.small,
  },
  converterLabel: { fontSize: 13, fontWeight: '600', color: COLORS.gray600, marginBottom: 6 },
  converterInput: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 14,
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
    marginBottom: 16,
  },
  currencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  currencySelector: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: COLORS.gray50,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    gap: 4,
  },
  currencyCode: { fontSize: 16, fontWeight: '700', color: COLORS.gray900 },
  swapButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 8,
  },
  convertButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  convertButtonText: { fontSize: 15, fontWeight: '700', color: COLORS.white },
  resultContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    alignItems: 'center',
    gap: 4,
  },
  resultAmount: { fontSize: 16, color: COLORS.gray600 },
  resultConverted: { fontSize: 28, fontWeight: '700', color: COLORS.primary },
  resultRate: { fontSize: 12, color: COLORS.gray500, marginTop: 4 },

  // Chart
  chartCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    ...SHADOWS.small,
  },
  chartTitle: { fontSize: 15, fontWeight: '700', color: COLORS.gray900, marginBottom: 16 },
  chartPlaceholder: { alignItems: 'center' },
  chartLine: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    width: '100%',
    height: 80,
    gap: 6,
  },
  chartBar: {
    flex: 1,
    backgroundColor: `${COLORS.primary}30`,
    borderRadius: 4,
    minWidth: 12,
  },
  chartNote: { fontSize: 12, color: COLORS.gray400, marginTop: 8 },

  // Rates
  ratesHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ratesUpdated: { fontSize: 11, color: COLORS.gray400 },
  ratesBase: { fontSize: 13, color: COLORS.gray500, marginBottom: 12 },
  ratesSection: { marginBottom: 16 },
  ratesSectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.gray500,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 4,
    gap: 10,
  },
  rateCode: { fontSize: 14, fontWeight: '700', color: COLORS.gray900, width: 40 },
  rateName: { flex: 1, fontSize: 13, color: COLORS.gray600 },
  rateValue: { fontSize: 14, fontWeight: '600', color: COLORS.primary },

  // Alerts
  alertSubtext: { fontSize: 13, color: COLORS.gray500, marginBottom: 16 },
  alertForm: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    ...SHADOWS.small,
  },
  alertPairRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 12,
  },
  alertPairCol: { flex: 1 },
  alertLabel: { fontSize: 13, fontWeight: '600', color: COLORS.gray600, marginBottom: 6 },
  alertCurrencyBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: COLORS.gray50,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    alignItems: 'center',
  },
  alertCurrencyText: { fontSize: 16, fontWeight: '700', color: COLORS.gray900 },
  alertDirectionRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  alertDirectionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.gray100,
  },
  alertDirectionActive: { backgroundColor: COLORS.primary },
  alertDirectionText: { fontSize: 14, fontWeight: '600', color: COLORS.gray600 },
  alertDirectionTextActive: { color: COLORS.white },
  input: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
    marginBottom: 16,
  },
  submitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitButtonText: { fontSize: 14, fontWeight: '700', color: COLORS.white },

  // Currency Picker
  pickerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
    zIndex: 100,
  },
  pickerCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    maxHeight: 400,
    ...SHADOWS.large,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  pickerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.gray900 },
  pickerList: { padding: 8 },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 10,
  },
  pickerItemSelected: { backgroundColor: `${COLORS.primary}10` },
  pickerCode: { fontSize: 14, fontWeight: '700', color: COLORS.gray900, width: 40 },
  pickerName: { flex: 1, fontSize: 14, color: COLORS.gray600 },

  // Error / Empty
  errorContainer: { alignItems: 'center', paddingVertical: 60 },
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
});
