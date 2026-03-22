import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../../constants/colors';
import { useWalletStore } from '../../stores/walletStore';
import { useTheme } from '../../contexts/ThemeContext';

const RECENT_RECIPIENTS = [
  { email: 'john.doe@example.com', name: 'John Doe' },
  { email: 'jane.smith@example.com', name: 'Jane Smith' },
  { email: 'alex.travel@example.com', name: 'Alex Travel' },
];

interface ReceiptData {
  recipientEmail: string;
  amount: number;
  description: string;
  timestamp: string;
  reference: string;
}

export default function SendMoneyScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { transfer } = useWalletStore();
  const [recipientEmail, setRecipientEmail] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const filteredRecipients = RECENT_RECIPIENTS.filter(
    (r) =>
      r.email.toLowerCase().includes(recipientEmail.toLowerCase()) ||
      r.name.toLowerCase().includes(recipientEmail.toLowerCase())
  );

  const handleSelectRecipient = (email: string) => {
    setRecipientEmail(email);
    setShowSuggestions(false);
  };

  const handleSend = async () => {
    if (!recipientEmail.trim()) {
      Alert.alert('Error', 'Please enter a recipient email');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(recipientEmail.trim())) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }

    if (parseFloat(amount) > 500000) {
      Alert.alert('Error', 'Maximum transfer amount is KES 500,000');
      return;
    }

    Alert.alert(
      'Confirm Transfer',
      `Send KES ${parseFloat(amount).toLocaleString()} to ${recipientEmail}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send',
          onPress: async () => {
            setLoading(true);
            try {
              await transfer(
                recipientEmail.trim(),
                parseFloat(amount),
                description.trim() || undefined
              );
              setReceipt({
                recipientEmail: recipientEmail.trim(),
                amount: parseFloat(amount),
                description: description.trim(),
                timestamp: new Date().toLocaleString(),
                reference: `TXN-${Date.now().toString(36).toUpperCase()}`,
              });
            } catch (error: any) {
              Alert.alert('Transfer Failed', error.message || 'Something went wrong');
            } finally {
              setLoading(false);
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
          <Text style={[styles.title, { color: theme.text }]}>Send Money</Text>
          <View style={{ width: 24 }} />
        </View>

        {/* Recipient */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Recipient</Text>
          <View style={styles.inputContainer}>
            <MaterialCommunityIcons
              name="email-outline"
              size={20}
              color={theme.textSecondary}
            />
            <TextInput
              style={[styles.input, { color: theme.text }]}
              placeholder="Recipient email address"
              placeholderTextColor={theme.textSecondary}
              keyboardType="email-address"
              autoCapitalize="none"
              value={recipientEmail}
              onChangeText={(text) => {
                setRecipientEmail(text);
                setShowSuggestions(text.length > 0);
              }}
              onFocus={() => setShowSuggestions(recipientEmail.length > 0)}
            />
            {recipientEmail.length > 0 && (
              <TouchableOpacity onPress={() => { setRecipientEmail(''); setShowSuggestions(false); }}>
                <MaterialCommunityIcons name="close-circle" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            )}
          </View>

          {/* Recipient suggestions */}
          {showSuggestions && filteredRecipients.length > 0 && (
            <View style={[styles.suggestionsContainer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.suggestionsLabel, { color: theme.textSecondary }]}>Recent</Text>
              {filteredRecipients.map((r) => (
                <TouchableOpacity
                  key={r.email}
                  style={[styles.suggestionRow, { borderBottomColor: theme.border }]}
                  onPress={() => handleSelectRecipient(r.email)}
                >
                  <View style={[styles.suggestionAvatar, { backgroundColor: `${COLORS.primary}15` }]}>
                    <MaterialCommunityIcons name="account" size={18} color={COLORS.primary} />
                  </View>
                  <View style={styles.suggestionInfo}>
                    <Text style={[styles.suggestionName, { color: theme.text }]}>{r.name}</Text>
                    <Text style={[styles.suggestionEmail, { color: theme.textSecondary }]}>{r.email}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Amount */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Amount</Text>
          <View style={styles.amountInputContainer}>
            <Text style={styles.currencySymbol}>KES</Text>
            <TextInput
              style={styles.amountInput}
              placeholder="0"
              placeholderTextColor={theme.textSecondary}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />
          </View>
          {amount && parseFloat(amount) > 0 && (
            <Text style={[styles.amountHint, { color: theme.textSecondary }]}>
              Transfer fee: KES 0 (Free)
            </Text>
          )}
        </View>

        {/* Description */}
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Description (Optional)</Text>
          <View style={styles.inputContainer}>
            <MaterialCommunityIcons
              name="text"
              size={20}
              color={theme.textSecondary}
            />
            <TextInput
              style={[styles.input, { color: theme.text }]}
              placeholder="What's this for?"
              placeholderTextColor={theme.textSecondary}
              value={description}
              onChangeText={setDescription}
            />
          </View>
        </View>

        {/* Transfer Summary */}
        {recipientEmail.trim() && amount && parseFloat(amount) > 0 && (
          <View style={[styles.summarySection, { backgroundColor: theme.card }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Summary</Text>
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>To</Text>
              <Text style={[styles.summaryValue, { color: theme.text }]} numberOfLines={1}>{recipientEmail}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Amount</Text>
              <Text style={[styles.summaryValueBold, { color: COLORS.primary }]}>
                KES {parseFloat(amount).toLocaleString()}
              </Text>
            </View>
            {description.trim() ? (
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Note</Text>
                <Text style={[styles.summaryValue, { color: theme.text }]} numberOfLines={1}>{description}</Text>
              </View>
            ) : null}
          </View>
        )}

        <View style={styles.spacer} />
      </ScrollView>

      {/* Send Button */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.sendButton, loading && styles.sendButtonDisabled]}
          onPress={handleSend}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={theme.card} />
          ) : (
            <>
              <MaterialCommunityIcons name="send" size={20} color={theme.card} />
              <Text style={styles.sendButtonText}>Send Money</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Transaction Receipt Modal */}
      <Modal visible={!!receipt} animationType="slide" transparent onRequestClose={() => {}}>
        <View style={styles.receiptOverlay}>
          <View style={[styles.receiptContent, { backgroundColor: theme.card }]}>
            <View style={styles.receiptIconWrap}>
              <MaterialCommunityIcons name="check-circle" size={56} color={COLORS.success} />
            </View>
            <Text style={[styles.receiptTitle, { color: theme.text }]}>Transfer Successful</Text>
            <Text style={[styles.receiptAmount, { color: COLORS.primary }]}>
              KES {receipt?.amount.toLocaleString()}
            </Text>

            <View style={[styles.receiptDetails, { borderColor: theme.border }]}>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: theme.textSecondary }]}>To</Text>
                <Text style={[styles.receiptValue, { color: theme.text }]} numberOfLines={1}>
                  {receipt?.recipientEmail}
                </Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: theme.textSecondary }]}>Reference</Text>
                <Text style={[styles.receiptValue, { color: theme.text }]}>{receipt?.reference}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: theme.textSecondary }]}>Date</Text>
                <Text style={[styles.receiptValue, { color: theme.text }]}>{receipt?.timestamp}</Text>
              </View>
              {receipt?.description ? (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptLabel, { color: theme.textSecondary }]}>Note</Text>
                  <Text style={[styles.receiptValue, { color: theme.text }]}>{receipt.description}</Text>
                </View>
              ) : null}
            </View>

            <TouchableOpacity
              style={styles.receiptDoneBtn}
              onPress={() => { setReceipt(null); router.back(); }}
            >
              <Text style={styles.receiptDoneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: COLORS.gray50,
    gap: 12,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 14,
    color: COLORS.gray900,
  },
  suggestionsContainer: {
    marginTop: 8,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  suggestionsLabel: {
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
    borderBottomWidth: 1,
  },
  suggestionAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  suggestionInfo: {
    flex: 1,
  },
  suggestionName: {
    fontSize: 14,
    fontWeight: '600',
  },
  suggestionEmail: {
    fontSize: 12,
    marginTop: 1,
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
  amountHint: {
    fontSize: 12,
    marginTop: 8,
  },
  currencySymbol: {
    fontSize: 20,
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
  summarySection: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginVertical: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
    maxWidth: '60%',
    textAlign: 'right',
  },
  summaryValueBold: {
    fontSize: 15,
    fontWeight: '700',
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
  sendButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sendButtonDisabled: {
    opacity: 0.6,
  },
  sendButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
  // Receipt modal
  receiptOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  receiptContent: {
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  receiptIconWrap: {
    marginBottom: 12,
  },
  receiptTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  receiptAmount: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 20,
  },
  receiptDetails: {
    width: '100%',
    borderTopWidth: 1,
    paddingTop: 16,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  receiptLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  receiptValue: {
    fontSize: 13,
    fontWeight: '600',
    maxWidth: '60%',
    textAlign: 'right',
  },
  receiptDoneBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 48,
    marginTop: 16,
  },
  receiptDoneBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
});
