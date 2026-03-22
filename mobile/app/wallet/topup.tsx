import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../../constants/colors';
import { useWalletStore } from '../../stores/walletStore';
import { useTheme } from '../../contexts/ThemeContext';

const PRESET_AMOUNTS = [1000, 5000, 10000, 50000];

const PAYMENT_METHODS = [
  { id: 'mpesa', name: 'M-Pesa', icon: 'cellphone' },
  { id: 'pesalink', name: 'PesaLink', icon: 'bank-check' },
  { id: 'card', name: 'Credit/Debit Card', icon: 'credit-card' },
  { id: 'bank', name: 'Bank Transfer', icon: 'bank-transfer' },
  { id: 'paypal', name: 'PayPal', icon: 'wallet-outline' },
];

export default function TopUpScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { topUp } = useWalletStore();
  const [amount, setAmount] = useState('');
  const [selectedMethod, setSelectedMethod] = useState('card');

  const handlePresetAmount = (value: number) => {
    setAmount(value.toString());
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const [processing, setProcessing] = useState(false);

  const handleConfirm = () => {
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }

    Alert.alert(
      'Confirm Top Up',
      `Add KES ${parseFloat(amount).toLocaleString()} to your wallet?`,
      [
        { text: 'Cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            setProcessing(true);
            try {
              await topUp(parseFloat(amount), selectedMethod);
              Alert.alert('Success', `KES ${parseFloat(amount).toLocaleString()} added to your wallet!`);
              router.back();
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Top up failed');
            } finally {
              setProcessing(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => router.back()}>
            <MaterialCommunityIcons
              name="arrow-left"
              size={24}
              color={COLORS.primary}
            />
          </TouchableOpacity>
          <Text style={[styles.title, { color: theme.text }]}>Top Up Wallet</Text>
          <View style={{ width: 24 }} />
        </View>

        {/* Amount Input */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Enter Amount</Text>
          <View style={styles.amountInputContainer}>
            <Text style={styles.currencySymbol}>KES</Text>
            <TextInput
              style={styles.amountInput}
              placeholder="0.00"
              placeholderTextColor={theme.textSecondary}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />
          </View>
        </View>

        {/* Preset Amounts */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Quick Amount</Text>
          <View style={styles.presetsGrid}>
            {PRESET_AMOUNTS.map((preset) => (
              <TouchableOpacity
                key={preset}
                style={[
                  styles.presetButton,
                  amount === preset.toString() &&
                  styles.presetButtonActive,
                ]}
                onPress={() => handlePresetAmount(preset)}
              >
                <Text
                  style={[
                    styles.presetText,
                    amount === preset.toString() &&
                    styles.presetTextActive,
                  ]}
                >
                  KES {preset.toLocaleString()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Payment Method */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Payment Method</Text>
          {PAYMENT_METHODS.map((method) => (
            <TouchableOpacity
              key={method.id}
              style={[
                styles.methodCard, { backgroundColor: theme.card },
                selectedMethod === method.id &&
                styles.methodCardActive,
              ]}
              onPress={() => setSelectedMethod(method.id)}
            >
              <MaterialCommunityIcons
                name={method.icon as any}
                size={24}
                color={
                  selectedMethod === method.id
                    ? COLORS.primary
                    : theme.textSecondary
                }
              />
              <View style={styles.methodInfo}>
                <Text
                  style={[
                    styles.methodName,
                    selectedMethod === method.id &&
                    styles.methodNameActive,
                  ]}
                >
                  {method.name}
                </Text>
              </View>
              <View
                style={[
                  styles.radio,
                  selectedMethod === method.id &&
                  styles.radioActive,
                ]}
              >
                {selectedMethod === method.id && (
                  <View style={styles.radioDot} />
                )}
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Summary */}
        {amount && (
          <View style={[styles.summarySection, { backgroundColor: theme.card }]}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Amount</Text>
              <Text style={styles.summaryValue}>
                KES {parseFloat(amount || '0').toFixed(2)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Processing Fee</Text>
              <Text style={styles.summaryValue}>
                KES {(parseFloat(amount || '0') * 0.01).toFixed(2)}
              </Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabelBold}>Total</Text>
              <Text style={styles.summaryValueBold}>
                KES {(parseFloat(amount || '0') * 1.01).toFixed(2)}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.spacer} />
      </ScrollView>

      {/* Confirm Button */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          onPress={handleConfirm}
          disabled={processing}
          style={styles.confirmButton}
        >
          <Text style={styles.confirmButtonText}>{processing ? 'Processing...' : 'Continue to Payment'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.gray50,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  section: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginVertical: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 12,
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: `${COLORS.primary}05`,
  },
  currencySymbol: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.primary,
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    paddingVertical: 16,
    fontSize: 32,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  presetButton: {
    flex: 1,
    minWidth: '48%',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.white,
    alignItems: 'center',
  },
  presetButtonActive: {
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}10`,
  },
  presetText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray700,
  },
  presetTextActive: {
    color: COLORS.primary,
  },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.white,
    marginBottom: 12,
    gap: 12,
  },
  methodCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}05`,
  },
  methodInfo: {
    flex: 1,
  },
  methodName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.gray700,
  },
  methodNameActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.gray300,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioActive: {
    borderColor: COLORS.primary,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
  },
  summarySection: {
    marginHorizontal: 16,
    marginVertical: 16,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryLabel: {
    fontSize: 14,
    color: COLORS.gray600,
    fontWeight: '500',
  },
  summaryLabelBold: {
    fontSize: 14,
    color: COLORS.gray900,
    fontWeight: '700',
  },
  summaryValue: {
    fontSize: 14,
    color: COLORS.gray900,
    fontWeight: '600',
  },
  summaryValueBold: {
    fontSize: 16,
    color: COLORS.primary,
    fontWeight: '700',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: COLORS.gray200,
    marginVertical: 12,
  },
  spacer: {
    height: 100,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
  },
  confirmButton: {
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
});
