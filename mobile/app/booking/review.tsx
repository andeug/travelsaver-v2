import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { BookingsService, PriceCalculation } from '../../services/bookings';
import { useTheme } from '../../contexts/ThemeContext';

export default function ReviewScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    destination_id: string;
    destination_name: string;
    check_in: string;
    check_out: string;
    guests: string;
    booking_type: string;
    nights: string;
    hotel_id: string;
    hotel_name: string;
    hotel_star_rating: string;
    hotel_address: string;
    room_type_id: string;
    room_type_name: string;
    price_per_night: string;
    hotel_amenities: string;
  }>();

  const [pricing, setPricing] = useState<PriceCalculation | null>(null);
  const [loadingPrice, setLoadingPrice] = useState(true);
  const [promoCode, setPromoCode] = useState('');
  const [promoApplied, setPromoApplied] = useState(false);
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [validatingPromo, setValidatingPromo] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [useWallet, setUseWallet] = useState(false);
  const [walletAmount, setWalletAmount] = useState(0);
  const [savingsGoals, setSavingsGoals] = useState<any[]>([]);
  const [selectedSavingsGoal, setSelectedSavingsGoal] = useState<string | null>(null);
  const [savingsAmount, setSavingsAmount] = useState(0);

  const nights = parseInt(params.nights || '1');
  const guests = parseInt(params.guests || '1');
  const pricePerNight = parseInt(params.price_per_night || '15000');
  const amenities = (params.hotel_amenities || '').split(',').filter(Boolean);

  useEffect(() => {
    loadPricing();
    loadWalletAndSavings();
  }, []);

  const loadPricing = async () => {
    setLoadingPrice(true);
    try {
      const result = await BookingsService.calculatePrice({
        destination_id: params.destination_id,
        check_in: params.check_in,
        check_out: params.check_out,
        guests,
        accommodation_id: params.hotel_id,
        room_type_id: params.room_type_id,
      });
      setPricing(result);
    } catch (e) {
      // Fallback local calculation
      const accommodationCost = pricePerNight * nights;
      const taxes = Math.round(accommodationCost * 0.16);
      const serviceFee = Math.round(accommodationCost * 0.05);
      setPricing({
        base_price: pricePerNight,
        accommodation_cost: accommodationCost,
        nights,
        guests,
        subtotal: accommodationCost,
        taxes,
        service_fee: serviceFee,
        discount: 0,
        wallet_applied: 0,
        savings_applied: 0,
        total: accommodationCost + taxes + serviceFee,
        currency: 'KES',
      });
    } finally {
      setLoadingPrice(false);
    }
  };

  const loadWalletAndSavings = async () => {
    try {
      const [wallet, savings] = await Promise.all([
        BookingsService.getWalletBalance(),
        BookingsService.getSavingsGoals(),
      ]);
      setWalletBalance(wallet.balance);
      setSavingsGoals(savings);
    } catch (e) {
      console.error('Failed to load wallet/savings:', e);
    }
  };

  const handleValidatePromo = async () => {
    if (!promoCode.trim()) return;
    setValidatingPromo(true);
    try {
      const result = await BookingsService.validatePromo(promoCode.trim());
      if (result.valid) {
        setPromoApplied(true);
        const discount = result.discount_amount || (pricing ? Math.round(pricing.subtotal * (result.discount_percent || 0) / 100) : 0);
        setPromoDiscount(discount);
        Alert.alert('Promo Applied', `Discount of KES ${discount.toLocaleString()} applied!`);
      } else {
        Alert.alert('Invalid Code', result.message || 'This promo code is not valid.');
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to validate promo code');
    } finally {
      setValidatingPromo(false);
    }
  };

  const getBaseTotal = () => {
    if (!pricing) return 0;
    return pricing.total - promoDiscount;
  };

  const handleToggleWallet = () => {
    if (!useWallet) {
      const remaining = getBaseTotal() - savingsAmount;
      const maxApply = Math.min(walletBalance, Math.max(0, remaining));
      setWalletAmount(maxApply);
      setUseWallet(true);
    } else {
      setWalletAmount(0);
      setUseWallet(false);
    }
  };

  const getTotal = () => {
    if (!pricing) return 0;
    return pricing.total - promoDiscount - walletAmount - savingsAmount;
  };

  const getFinalTotal = () => {
    return Math.max(0, getTotal());
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  };

  const handleProceedToPayment = () => {
    router.push({
      pathname: '/booking/payment',
      params: {
        ...params,
        total_amount: String(getFinalTotal()),
        subtotal: String(pricing?.subtotal || 0),
        taxes: String(pricing?.taxes || 0),
        service_fee: String(pricing?.service_fee || 0),
        promo_code: promoApplied ? promoCode : '',
        promo_discount: String(promoDiscount),
        wallet_amount: String(walletAmount),
        savings_goal_id: selectedSavingsGoal || '',
        savings_amount: String(savingsAmount),
      },
    });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.gray700} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Review Booking</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress */}
      <View style={[styles.progressContainer, { backgroundColor: theme.card }]}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: '75%' }]} />
        </View>
        <Text style={styles.progressLabel}>Step 3 of 4</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 140 }}>
        {/* Booking Summary Card */}
        <View style={[styles.summaryCard, { backgroundColor: theme.card }]}>
          <View style={styles.summaryHeader}>
            <MaterialCommunityIcons name="clipboard-check-outline" size={22} color={COLORS.primary} />
            <Text style={styles.summaryHeaderText}>Booking Summary</Text>
          </View>

          {/* Destination */}
          <View style={styles.summaryRow}>
            <View style={styles.summaryIconCol}>
              <MaterialCommunityIcons name="map-marker" size={18} color={COLORS.primary} />
            </View>
            <View style={styles.summaryInfoCol}>
              <Text style={styles.summaryLabel}>Destination</Text>
              <Text style={styles.summaryValue}>{params.destination_name}</Text>
            </View>
          </View>

          {/* Dates */}
          <View style={styles.summaryRow}>
            <View style={styles.summaryIconCol}>
              <MaterialCommunityIcons name="calendar-range" size={18} color={COLORS.primary} />
            </View>
            <View style={styles.summaryInfoCol}>
              <Text style={styles.summaryLabel}>Dates</Text>
              <Text style={styles.summaryValue}>
                {formatDate(params.check_in)} - {formatDate(params.check_out)}
              </Text>
              <Text style={styles.summaryMeta}>{nights} night{nights > 1 ? 's' : ''}</Text>
            </View>
          </View>

          {/* Guests */}
          <View style={styles.summaryRow}>
            <View style={styles.summaryIconCol}>
              <MaterialCommunityIcons name="account-group" size={18} color={COLORS.primary} />
            </View>
            <View style={styles.summaryInfoCol}>
              <Text style={styles.summaryLabel}>Travelers</Text>
              <Text style={styles.summaryValue}>{guests} traveler{guests > 1 ? 's' : ''}</Text>
            </View>
          </View>

          {/* Accommodation */}
          <View style={[styles.summaryRow, { borderBottomWidth: 0 }]}>
            <View style={styles.summaryIconCol}>
              <MaterialCommunityIcons name="bed" size={18} color={COLORS.primary} />
            </View>
            <View style={styles.summaryInfoCol}>
              <Text style={styles.summaryLabel}>Accommodation</Text>
              <Text style={styles.summaryValue}>{params.hotel_name}</Text>
              <Text style={styles.summaryMeta}>
                {params.room_type_name} {' '} {'*'.repeat(parseInt(params.hotel_star_rating || '0'))}
              </Text>
              <View style={styles.amenitiesList}>
                {amenities.slice(0, 4).map((a) => (
                  <View key={a} style={styles.miniAmenity}>
                    <MaterialCommunityIcons name="check" size={10} color={COLORS.success} />
                    <Text style={styles.miniAmenityText}>{a}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </View>

        {/* Promo Code */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Promo Code</Text>
          <View style={styles.promoRow}>
            <TextInput
              style={[styles.promoInput, { backgroundColor: theme.background, color: theme.text }, promoApplied && styles.promoInputApplied]}
              placeholder="Enter promo code"
              placeholderTextColor={COLORS.gray400}
              value={promoCode}
              onChangeText={setPromoCode}
              autoCapitalize="characters"
              editable={!promoApplied}
            />
            {promoApplied ? (
              <TouchableOpacity
                style={styles.promoRemoveBtn}
                onPress={() => {
                  setPromoApplied(false);
                  setPromoDiscount(0);
                  setPromoCode('');
                }}
              >
                <MaterialCommunityIcons name="close" size={18} color={COLORS.error} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.promoApplyBtn, !promoCode.trim() && styles.promoApplyBtnDisabled]}
                onPress={handleValidatePromo}
                disabled={!promoCode.trim() || validatingPromo}
              >
                {validatingPromo ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Text style={styles.promoApplyText}>Apply</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
          {promoApplied && (
            <View style={styles.promoSuccess}>
              <MaterialCommunityIcons name="check-circle" size={16} color={COLORS.success} />
              <Text style={styles.promoSuccessText}>
                Promo applied! -KES {promoDiscount.toLocaleString()}
              </Text>
            </View>
          )}
        </View>

        {/* Wallet & Savings */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Apply Balance</Text>

          {/* Wallet */}
          <TouchableOpacity style={[styles.balanceOption, { borderBottomColor: theme.border }]} onPress={handleToggleWallet}>
            <View style={styles.balanceIcon}>
              <MaterialCommunityIcons name="wallet" size={22} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.balanceOptionTitle}>Wallet Balance</Text>
              <Text style={styles.balanceOptionAmount}>KES {walletBalance.toLocaleString()} available</Text>
            </View>
            <View style={[styles.checkbox, useWallet && styles.checkboxActive]}>
              {useWallet && <MaterialCommunityIcons name="check" size={14} color={COLORS.white} />}
            </View>
          </TouchableOpacity>
          {useWallet && (
            <View style={styles.applyAmountRow}>
              <Text style={styles.applyLabel}>Amount to apply:</Text>
              <Text style={styles.applyValue}>-KES {walletAmount.toLocaleString()}</Text>
            </View>
          )}

          {/* Savings Goals */}
          {savingsGoals.length > 0 && (
            <>
              <Text style={styles.subSectionTitle}>Savings Goals</Text>
              {savingsGoals.map((goal) => {
                const isSelected = selectedSavingsGoal === goal.id;
                return (
                  <TouchableOpacity
                    key={goal.id}
                    style={[styles.balanceOption, { borderBottomColor: theme.border }]}
                    onPress={() => {
                      if (isSelected) {
                        setSelectedSavingsGoal(null);
                        setSavingsAmount(0);
                      } else {
                        setSelectedSavingsGoal(goal.id);
                        const maxApply = Math.min(goal.current_amount || 0, getFinalTotal());
                        setSavingsAmount(maxApply);
                      }
                    }}
                  >
                    <View style={styles.balanceIcon}>
                      <MaterialCommunityIcons name="piggy-bank" size={22} color={COLORS.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.balanceOptionTitle}>{goal.name}</Text>
                      <Text style={styles.balanceOptionAmount}>
                        KES {(goal.current_amount || 0).toLocaleString()} saved
                      </Text>
                    </View>
                    <View style={[styles.checkbox, isSelected && styles.checkboxActive]}>
                      {isSelected && <MaterialCommunityIcons name="check" size={14} color={COLORS.white} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
              {selectedSavingsGoal && savingsAmount > 0 && (
                <View style={styles.applyAmountRow}>
                  <Text style={styles.applyLabel}>Savings applied:</Text>
                  <Text style={styles.applyValue}>-KES {savingsAmount.toLocaleString()}</Text>
                </View>
              )}
            </>
          )}
        </View>

        {/* Price Breakdown */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Price Breakdown</Text>
          {loadingPrice ? (
            <ActivityIndicator size="small" color={COLORS.primary} style={{ padding: 20 }} />
          ) : pricing ? (
            <View>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>
                  KES {pricePerNight.toLocaleString()} x {nights} night{nights > 1 ? 's' : ''}
                </Text>
                <Text style={styles.priceValue}>KES {pricing.accommodation_cost.toLocaleString()}</Text>
              </View>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>Taxes (16%)</Text>
                <Text style={styles.priceValue}>KES {pricing.taxes.toLocaleString()}</Text>
              </View>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>Service fee</Text>
                <Text style={styles.priceValue}>KES {pricing.service_fee.toLocaleString()}</Text>
              </View>
              {promoDiscount > 0 && (
                <View style={styles.priceRow}>
                  <Text style={[styles.priceLabel, { color: COLORS.success }]}>Promo discount</Text>
                  <Text style={[styles.priceValue, { color: COLORS.success }]}>-KES {promoDiscount.toLocaleString()}</Text>
                </View>
              )}
              {walletAmount > 0 && (
                <View style={styles.priceRow}>
                  <Text style={[styles.priceLabel, { color: COLORS.success }]}>Wallet balance</Text>
                  <Text style={[styles.priceValue, { color: COLORS.success }]}>-KES {walletAmount.toLocaleString()}</Text>
                </View>
              )}
              {savingsAmount > 0 && (
                <View style={styles.priceRow}>
                  <Text style={[styles.priceLabel, { color: COLORS.success }]}>Savings applied</Text>
                  <Text style={[styles.priceValue, { color: COLORS.success }]}>-KES {savingsAmount.toLocaleString()}</Text>
                </View>
              )}
              <View style={styles.priceDivider} />
              <View style={styles.priceRow}>
                <Text style={styles.priceTotalLabel}>Total to Pay</Text>
                <Text style={styles.priceTotalValue}>KES {getFinalTotal().toLocaleString()}</Text>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <View style={styles.footerPriceRow}>
          <Text style={styles.footerPriceLabel}>Total</Text>
          <Text style={styles.footerPriceValue}>KES {getFinalTotal().toLocaleString()}</Text>
        </View>
        <TouchableOpacity style={styles.nextButton} onPress={handleProceedToPayment}>
          <Text style={styles.nextButtonText}>Proceed to Payment</Text>
          <MaterialCommunityIcons name="arrow-right" size={20} color={COLORS.white} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.gray50, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },

  progressContainer: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white },
  progressTrack: { height: 4, backgroundColor: COLORS.gray100, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: COLORS.primary, borderRadius: 2 },
  progressLabel: { fontSize: 12, fontWeight: '600', color: COLORS.gray500, marginTop: 6, textAlign: 'right' },

  summaryCard: {
    backgroundColor: COLORS.white,
    margin: 16,
    borderRadius: 16,
    overflow: 'hidden',
    ...SHADOWS.medium,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 16,
    backgroundColor: `${COLORS.primary}08`,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  summaryHeaderText: { fontSize: 16, fontWeight: '700', color: COLORS.primary },

  summaryRow: {
    flexDirection: 'row',
    padding: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
    gap: 12,
  },
  summaryIconCol: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryInfoCol: { flex: 1 },
  summaryLabel: { fontSize: 11, fontWeight: '600', color: COLORS.gray400, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
  summaryValue: { fontSize: 14, fontWeight: '700', color: COLORS.gray900 },
  summaryMeta: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },

  amenitiesList: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6, gap: 8 },
  miniAmenity: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  miniAmenityText: { fontSize: 11, color: COLORS.gray600 },

  section: { backgroundColor: COLORS.white, paddingHorizontal: 16, paddingVertical: 16, marginTop: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.gray900, marginBottom: 12 },
  subSectionTitle: { fontSize: 13, fontWeight: '600', color: COLORS.gray600, marginTop: 12, marginBottom: 8 },

  promoRow: { flexDirection: 'row', gap: 10 },
  promoInput: {
    flex: 1,
    borderWidth: 2,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
    letterSpacing: 1,
  },
  promoInputApplied: { borderColor: COLORS.success, backgroundColor: `${COLORS.success}08` },
  promoApplyBtn: {
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  promoApplyBtnDisabled: { backgroundColor: COLORS.gray300 },
  promoApplyText: { fontSize: 14, fontWeight: '700', color: COLORS.white },
  promoRemoveBtn: {
    width: 44,
    borderRadius: 12,
    backgroundColor: `${COLORS.error}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  promoSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 8,
  },
  promoSuccessText: { fontSize: 13, fontWeight: '600', color: COLORS.success },

  balanceOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  balanceIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  balanceOptionTitle: { fontSize: 14, fontWeight: '600', color: COLORS.gray900 },
  balanceOptionAmount: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.gray300,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },

  applyAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 52,
  },
  applyLabel: { fontSize: 13, color: COLORS.gray500 },
  applyValue: { fontSize: 13, fontWeight: '700', color: COLORS.success },

  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  priceLabel: { fontSize: 14, color: COLORS.gray600 },
  priceValue: { fontSize: 14, fontWeight: '600', color: COLORS.gray900 },
  priceDivider: { height: 1, backgroundColor: COLORS.gray200, marginVertical: 8 },
  priceTotalLabel: { fontSize: 16, fontWeight: '700', color: COLORS.gray900 },
  priceTotalValue: { fontSize: 20, fontWeight: '700', color: COLORS.primary },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    ...SHADOWS.medium,
  },
  footerPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  footerPriceLabel: { fontSize: 14, fontWeight: '600', color: COLORS.gray600 },
  footerPriceValue: { fontSize: 20, fontWeight: '700', color: COLORS.primary },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
  },
  nextButtonText: { fontSize: 16, fontWeight: '700', color: COLORS.white },
});
