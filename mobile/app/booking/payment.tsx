import React, { useState } from 'react';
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
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS } from '../../constants/colors';
import { BookingsService } from '../../services/bookings';
import { useTheme } from '../../contexts/ThemeContext';

const PAYMENT_METHODS = [
  { id: 'mpesa', name: 'M-Pesa', icon: 'cellphone', description: 'Pay via M-Pesa mobile money', fields: ['phone'] },
  { id: 'card', name: 'Credit/Debit Card', icon: 'credit-card', description: 'Visa, Mastercard, Amex', fields: ['card_number', 'expiry', 'cvv', 'name'] },
  { id: 'wallet', name: 'TravelSaver Wallet', icon: 'wallet', description: 'Pay from your wallet balance', fields: [] },
  { id: 'paypal', name: 'PayPal', icon: 'wallet-outline', description: 'Pay with PayPal account', fields: ['email'] },
];

export default function PaymentScreen() {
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
    total_amount: string;
    subtotal: string;
    taxes: string;
    service_fee: string;
    promo_code: string;
    promo_discount: string;
    wallet_amount: string;
    savings_goal_id: string;
    savings_amount: string;
  }>();

  const totalAmount = parseFloat(params.total_amount || '0');

  const [selectedMethod, setSelectedMethod] = useState('mpesa');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');
  const [paypalEmail, setPaypalEmail] = useState('');
  const [processing, setProcessing] = useState(false);
  const [showProcessing, setShowProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState(0);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [retryBookingId, setRetryBookingId] = useState<string | null>(null);

  const PROCESSING_STEPS = [
    'Verifying payment details...',
    'Creating booking...',
    'Processing payment...',
    'Confirming reservation...',
  ];

  const validatePayment = (): boolean => {
    if (selectedMethod === 'mpesa') {
      if (!phoneNumber || phoneNumber.length < 9) {
        Alert.alert('Error', 'Please enter a valid M-Pesa phone number');
        return false;
      }
    } else if (selectedMethod === 'card') {
      if (!cardNumber || cardNumber.replace(/\s/g, '').length < 16) {
        Alert.alert('Error', 'Please enter a valid card number');
        return false;
      }
      if (!cardExpiry || cardExpiry.length < 5) {
        Alert.alert('Error', 'Please enter a valid expiry date');
        return false;
      }
      if (!cardCvv || cardCvv.length < 3) {
        Alert.alert('Error', 'Please enter a valid CVV');
        return false;
      }
      if (!cardName.trim()) {
        Alert.alert('Error', 'Please enter the cardholder name');
        return false;
      }
    } else if (selectedMethod === 'paypal') {
      if (!paypalEmail || !paypalEmail.includes('@')) {
        Alert.alert('Error', 'Please enter a valid PayPal email');
        return false;
      }
    }
    return true;
  };

  const formatCardNumber = (text: string) => {
    const cleaned = text.replace(/\D/g, '').substring(0, 16);
    const formatted = cleaned.replace(/(.{4})/g, '$1 ').trim();
    setCardNumber(formatted);
  };

  const formatExpiry = (text: string) => {
    const cleaned = text.replace(/\D/g, '').substring(0, 4);
    if (cleaned.length >= 2) {
      setCardExpiry(`${cleaned.substring(0, 2)}/${cleaned.substring(2)}`);
    } else {
      setCardExpiry(cleaned);
    }
  };

  const processPaymentForBooking = async (bookingId: string): Promise<boolean> => {
    if (totalAmount <= 0 || selectedMethod === 'wallet') {
      return true;
    }

    try {
      await BookingsService.processPayment(bookingId, {
        payment_method: selectedMethod,
        amount: totalAmount,
        phone_number: selectedMethod === 'mpesa' ? phoneNumber : undefined,
      });
      return true;
    } catch (paymentErr: any) {
      // Payment failed after booking was created - offer retry
      const errorMsg = paymentErr.message || 'Payment processing failed';
      console.error('Payment processing failed for booking:', bookingId, errorMsg);
      setRetryBookingId(bookingId);
      setPaymentError(errorMsg);
      return false;
    }
  };

  const handleRetryPayment = async () => {
    if (!retryBookingId) return;

    setPaymentError(null);
    setShowProcessing(true);
    setProcessing(true);
    setProcessingStep(2); // Jump to payment step

    try {
      const paymentSuccess = await processPaymentForBooking(retryBookingId);

      if (paymentSuccess) {
        setProcessingStep(3);
        await new Promise((resolve) => setTimeout(resolve, 800));

        setShowProcessing(false);
        setProcessing(false);
        setRetryBookingId(null);

        router.replace({
          pathname: '/booking/confirmation',
          params: {
            booking_id: retryBookingId,
            booking_reference: `TS-${Date.now().toString(36).toUpperCase()}`,
            destination_name: params.destination_name,
            hotel_name: params.hotel_name,
            room_type_name: params.room_type_name,
            check_in: params.check_in,
            check_out: params.check_out,
            guests: params.guests,
            nights: params.nights,
            total_amount: params.total_amount,
            payment_method: selectedMethod,
            status: 'confirmed',
          },
        });
      } else {
        setShowProcessing(false);
        setProcessing(false);
      }
    } catch (e: any) {
      setShowProcessing(false);
      setProcessing(false);
      setPaymentError(e.message || 'Payment retry failed. Please try again.');
    }
  };

  const handlePayment = async () => {
    if (!validatePayment()) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowProcessing(true);
    setProcessing(true);
    setProcessingStep(0);
    setPaymentError(null);
    setRetryBookingId(null);

    try {
      // Step 0: Verifying payment details
      setProcessingStep(0);
      await new Promise((resolve) => setTimeout(resolve, 800));

      // Step 1: Creating booking
      setProcessingStep(1);
      let booking;
      try {
        booking = await BookingsService.create({
          destination_id: params.destination_id,
          check_in: params.check_in,
          check_out: params.check_out,
          guests: parseInt(params.guests || '1'),
          booking_type: params.booking_type,
          accommodation_id: params.hotel_id,
          room_type_id: params.room_type_id,
          promo_code: params.promo_code || undefined,
          wallet_amount: parseFloat(params.wallet_amount || '0') || undefined,
          savings_goal_id: params.savings_goal_id || undefined,
          savings_amount: parseFloat(params.savings_amount || '0') || undefined,
          payment_method: selectedMethod,
        });
      } catch (bookingErr: any) {
        // Booking creation failed - no booking was created, safe to retry fully
        throw new Error(bookingErr.message || 'Failed to create booking. Please check your connection and try again.');
      }

      // Step 2: Processing payment
      setProcessingStep(2);
      const paymentSuccess = await processPaymentForBooking(booking.id);

      if (!paymentSuccess) {
        // Payment failed but booking exists - show retry UI
        setShowProcessing(false);
        setProcessing(false);
        return;
      }

      // Step 3: Confirming reservation
      setProcessingStep(3);
      await new Promise((resolve) => setTimeout(resolve, 800));

      setShowProcessing(false);
      setProcessing(false);

      // Navigate to confirmation
      router.replace({
        pathname: '/booking/confirmation',
        params: {
          booking_id: booking.id,
          booking_reference: booking.booking_reference || `TS-${Date.now().toString(36).toUpperCase()}`,
          destination_name: params.destination_name,
          hotel_name: params.hotel_name,
          room_type_name: params.room_type_name,
          check_in: params.check_in,
          check_out: params.check_out,
          guests: params.guests,
          nights: params.nights,
          total_amount: params.total_amount,
          payment_method: selectedMethod,
          status: 'confirmed',
        },
      });
    } catch (e: any) {
      setShowProcessing(false);
      setProcessing(false);

      // Check if this is a network error
      const isNetworkError = e.message?.toLowerCase().includes('network') ||
        e.message?.toLowerCase().includes('timeout') ||
        e.message?.toLowerCase().includes('fetch') ||
        e.code === 'ERR_NETWORK';

      Alert.alert(
        isNetworkError ? 'Connection Error' : 'Booking Failed',
        isNetworkError
          ? 'Please check your internet connection and try again.'
          : (e.message || 'Something went wrong. Please try again.'),
        [
          { text: 'Try Again', onPress: () => handlePayment() },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} disabled={processing}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.gray700} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Payment</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress */}
      <View style={[styles.progressContainer, { backgroundColor: theme.card }]}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: '100%' }]} />
        </View>
        <Text style={styles.progressLabel}>Step 4 of 4</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 140 }}>
        {/* Amount to Pay */}
        <View style={[styles.amountCard]}>
          <Text style={styles.amountLabel}>Amount to Pay</Text>
          <Text style={styles.amountValue}>KES {totalAmount.toLocaleString()}</Text>
          <Text style={styles.amountMeta}>for {params.destination_name}</Text>
        </View>

        {/* Payment Methods */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Payment Method</Text>
          {PAYMENT_METHODS.map((method) => (
            <TouchableOpacity
              key={method.id}
              style={[
                styles.methodCard, { backgroundColor: theme.card },
                selectedMethod === method.id && styles.methodCardActive,
              ]}
              onPress={() => {
                setSelectedMethod(method.id);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              accessibilityLabel={`${method.name}: ${method.description}${selectedMethod === method.id ? ', selected' : ''}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedMethod === method.id }}
            >
              <View style={[
                styles.methodIconContainer,
                selectedMethod === method.id && styles.methodIconContainerActive,
              ]}>
                <MaterialCommunityIcons
                  name={method.icon as any}
                  size={24}
                  color={selectedMethod === method.id ? COLORS.white : COLORS.gray400}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.methodName, selectedMethod === method.id && styles.methodNameActive]}>
                  {method.name}
                </Text>
                <Text style={styles.methodDesc}>{method.description}</Text>
              </View>
              <View style={[styles.radio, selectedMethod === method.id && styles.radioActive]}>
                {selectedMethod === method.id && <View style={styles.radioDot} />}
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Payment Details */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Payment Details</Text>

          {selectedMethod === 'mpesa' && (
            <View>
              <Text style={styles.inputLabel}>M-Pesa Phone Number</Text>
              <View style={styles.phoneInputRow}>
                <View style={styles.phonePrefix}>
                  <Text style={styles.phonePrefixText}>+254</Text>
                </View>
                <TextInput
                  style={styles.phoneInput}
                  placeholder="7XX XXX XXX"
                  placeholderTextColor={COLORS.gray400}
                  keyboardType="phone-pad"
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                  maxLength={10}
                />
              </View>
              <View style={styles.mpesaNotice}>
                <MaterialCommunityIcons name="information-outline" size={16} color={COLORS.info} />
                <Text style={styles.mpesaNoticeText}>
                  You will receive an M-Pesa prompt on your phone to confirm payment
                </Text>
              </View>
            </View>
          )}

          {selectedMethod === 'card' && (
            <View>
              <Text style={styles.inputLabel}>Cardholder Name</Text>
              <TextInput
                style={styles.input}
                placeholder="John Doe"
                placeholderTextColor={COLORS.gray400}
                value={cardName}
                onChangeText={setCardName}
                autoCapitalize="words"
              />

              <Text style={styles.inputLabel}>Card Number</Text>
              <View style={styles.cardInputRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="0000 0000 0000 0000"
                  placeholderTextColor={COLORS.gray400}
                  keyboardType="number-pad"
                  value={cardNumber}
                  onChangeText={formatCardNumber}
                  maxLength={19}
                />
                <View style={styles.cardIcons}>
                  <MaterialCommunityIcons name="credit-card" size={20} color={COLORS.gray400} />
                </View>
              </View>

              <View style={styles.cardRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Expiry</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="MM/YY"
                    placeholderTextColor={COLORS.gray400}
                    keyboardType="number-pad"
                    value={cardExpiry}
                    onChangeText={formatExpiry}
                    maxLength={5}
                  />
                </View>
                <View style={{ width: 16 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>CVV</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="123"
                    placeholderTextColor={COLORS.gray400}
                    keyboardType="number-pad"
                    value={cardCvv}
                    onChangeText={setCardCvv}
                    maxLength={4}
                    secureTextEntry
                  />
                </View>
              </View>
            </View>
          )}

          {selectedMethod === 'wallet' && (
            <View style={styles.walletNotice}>
              <MaterialCommunityIcons name="wallet-outline" size={32} color={COLORS.primary} />
              <Text style={styles.walletNoticeText}>
                Payment will be deducted from your TravelSaver wallet balance
              </Text>
            </View>
          )}

          {selectedMethod === 'paypal' && (
            <View>
              <Text style={styles.inputLabel}>PayPal Email</Text>
              <TextInput
                style={styles.input}
                placeholder="your@email.com"
                placeholderTextColor={COLORS.gray400}
                keyboardType="email-address"
                value={paypalEmail}
                onChangeText={setPaypalEmail}
                autoCapitalize="none"
              />
              <View style={styles.mpesaNotice}>
                <MaterialCommunityIcons name="information-outline" size={16} color={COLORS.info} />
                <Text style={styles.mpesaNoticeText}>
                  You will be redirected to PayPal to complete payment
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Security Note */}
        <View style={styles.securityNote}>
          <MaterialCommunityIcons name="shield-check" size={18} color={COLORS.success} />
          <Text style={styles.securityText}>
            Your payment details are encrypted and secure. We never store your card information.
          </Text>
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.payButton, processing && styles.payButtonDisabled]}
          onPress={handlePayment}
          disabled={processing}
          accessibilityLabel={`Pay KES ${totalAmount.toLocaleString()}`}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="lock" size={18} color={COLORS.white} />
          <Text style={styles.payButtonText}>
            Pay KES {totalAmount.toLocaleString()}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Payment Error / Retry Modal */}
      <Modal visible={!!paymentError && !showProcessing} transparent animationType="fade">
        <View style={styles.processingOverlay}>
          <View style={[styles.processingCard, { backgroundColor: theme.card }]}>
            <MaterialCommunityIcons name="alert-circle-outline" size={48} color={COLORS.error} style={{ marginBottom: 16 }} />
            <Text style={styles.processingTitle}>Payment Failed</Text>
            <Text style={[styles.processingStep, { marginBottom: 8 }]}>{paymentError}</Text>
            <Text style={[styles.processingWarn, { marginBottom: 20 }]}>
              Your booking has been created but payment was not completed.
            </Text>

            <TouchableOpacity
              style={[styles.payButton, { marginBottom: 10, width: '100%' }]}
              onPress={handleRetryPayment}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="refresh" size={18} color={COLORS.white} />
              <Text style={styles.payButtonText}>Retry Payment</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.payButton, { backgroundColor: COLORS.gray200, width: '100%' }]}
              onPress={() => {
                setPaymentError(null);
                // Navigate to booking detail so user can pay later
                if (retryBookingId) {
                  router.replace({
                    pathname: '/booking/confirmation',
                    params: {
                      booking_id: retryBookingId,
                      booking_reference: `TS-${Date.now().toString(36).toUpperCase()}`,
                      destination_name: params.destination_name,
                      hotel_name: params.hotel_name,
                      room_type_name: params.room_type_name,
                      check_in: params.check_in,
                      check_out: params.check_out,
                      guests: params.guests,
                      nights: params.nights,
                      total_amount: params.total_amount,
                      payment_method: selectedMethod,
                      status: 'pending_payment',
                    },
                  });
                }
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.payButtonText, { color: COLORS.gray700 }]}>Pay Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Processing Modal */}
      <Modal visible={showProcessing} transparent animationType="fade">
        <View style={styles.processingOverlay}>
          <View style={[styles.processingCard, { backgroundColor: theme.card }]}>
            <ActivityIndicator size="large" color={COLORS.primary} style={{ marginBottom: 20 }} />
            <Text style={styles.processingTitle}>Processing Payment</Text>
            <Text style={styles.processingStep}>{PROCESSING_STEPS[processingStep]}</Text>

            <View style={styles.processingProgress}>
              {PROCESSING_STEPS.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.processingDot,
                    idx <= processingStep && styles.processingDotActive,
                  ]}
                />
              ))}
            </View>

            <Text style={styles.processingWarn}>Please do not close the app</Text>
          </View>
        </View>
      </Modal>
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

  amountCard: {
    margin: 16,
    padding: 24,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    ...SHADOWS.large,
  },
  amountLabel: { fontSize: 13, color: `${COLORS.white}80`, fontWeight: '500' },
  amountValue: { fontSize: 36, fontWeight: '700', color: COLORS.white, marginTop: 4 },
  amountMeta: { fontSize: 13, color: `${COLORS.white}80`, marginTop: 4 },

  section: { backgroundColor: COLORS.white, paddingHorizontal: 16, paddingVertical: 16, marginTop: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.gray900, marginBottom: 12 },

  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.white,
    marginBottom: 10,
    gap: 12,
  },
  methodCardActive: { borderColor: COLORS.primary, backgroundColor: `${COLORS.primary}05` },
  methodIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  methodIconContainerActive: { backgroundColor: COLORS.primary },
  methodName: { fontSize: 14, fontWeight: '600', color: COLORS.gray700 },
  methodNameActive: { color: COLORS.primary, fontWeight: '700' },
  methodDesc: { fontSize: 12, color: COLORS.gray400, marginTop: 2 },

  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.gray300,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioActive: { borderColor: COLORS.primary },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.primary },

  inputLabel: { fontSize: 13, fontWeight: '600', color: COLORS.gray700, marginBottom: 8, marginTop: 12 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 15,
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
  },

  phoneInputRow: { flexDirection: 'row', gap: 8 },
  phonePrefix: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: COLORS.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  phonePrefixText: { fontSize: 15, fontWeight: '600', color: COLORS.gray700 },
  phoneInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 15,
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
  },

  mpesaNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: `${COLORS.info}10`,
  },
  mpesaNoticeText: { flex: 1, fontSize: 12, color: COLORS.info, lineHeight: 18 },

  cardInputRow: { flexDirection: 'row', alignItems: 'center' },
  cardIcons: { position: 'absolute', right: 14 },
  cardRow: { flexDirection: 'row', marginTop: 0 },

  walletNotice: {
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  walletNoticeText: { fontSize: 14, color: COLORS.gray600, textAlign: 'center', lineHeight: 20 },

  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 16,
    padding: 12,
    borderRadius: 10,
    backgroundColor: `${COLORS.success}08`,
  },
  securityText: { flex: 1, fontSize: 12, color: COLORS.gray600, lineHeight: 18 },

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
  payButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
  },
  payButtonDisabled: { backgroundColor: COLORS.gray300 },
  payButtonText: { fontSize: 16, fontWeight: '700', color: COLORS.white },

  processingOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  processingCard: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 32,
    marginHorizontal: 32,
    alignItems: 'center',
    ...SHADOWS.large,
  },
  processingTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900, marginBottom: 8 },
  processingStep: { fontSize: 14, color: COLORS.gray600, textAlign: 'center', marginBottom: 20 },
  processingProgress: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  processingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.gray200,
  },
  processingDotActive: { backgroundColor: COLORS.primary },
  processingWarn: { fontSize: 11, color: COLORS.gray400 },
});
