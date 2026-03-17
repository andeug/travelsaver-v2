import React, { useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS } from '../../constants/colors';
import { useWalletStore } from '../../stores/walletStore';

export default function WalletScreen() {
  const router = useRouter();
  const {
    balance,
    currency,
    transactions,
    isLoading,
    refreshWallet,
  } = useWalletStore();

  useEffect(() => {
    refreshWallet();
  }, []);

  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshWallet();
    setRefreshing(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [refreshWallet]);

  const totalIncome = transactions
    .filter(t => isIncome(t))
    .reduce((sum, t) => sum + Math.abs(t.amount || 0), 0);
  const totalExpense = transactions
    .filter(t => !isIncome(t))
    .reduce((sum, t) => sum + Math.abs(t.amount || 0), 0);

  if (isLoading && transactions.length === 0 && balance === 0) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Wallet</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        <View style={styles.balanceCard} accessibilityLabel={`Available balance: ${currency} ${balance.toLocaleString()}`}>
          <Text style={styles.balanceLabel}>Available Balance</Text>
          <Text style={styles.balanceAmount}>{currency} {balance.toLocaleString()}</Text>

          <View style={styles.cardActions}>
            <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/wallet/topup')}>
              <MaterialCommunityIcons name="plus-circle" size={24} color={COLORS.white} />
              <Text style={styles.actionLabel}>Top Up</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/wallet/send')}>
              <MaterialCommunityIcons name="send" size={24} color={COLORS.white} />
              <Text style={styles.actionLabel}>Send</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/wallet/pay')}>
              <MaterialCommunityIcons name="credit-card" size={24} color={COLORS.white} />
              <Text style={styles.actionLabel}>Pay</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Summary */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total Income</Text>
            <Text style={[styles.statAmount, { color: COLORS.success }]}>+{currency} {totalIncome.toLocaleString()}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total Expense</Text>
            <Text style={[styles.statAmount, { color: COLORS.error }]}>-{currency} {totalExpense.toLocaleString()}</Text>
          </View>
        </View>

        {/* Transaction History */}
        <View style={styles.historySection}>
          <Text style={styles.sectionTitle}>Transaction History</Text>
          {transactions.length === 0 ? (
            <Text style={{ padding: 16, color: COLORS.gray500, textAlign: 'center' }}>No transactions yet</Text>
          ) : transactions.map((tx) => (
            <View
              key={tx.id}
              style={styles.txRow}
              accessibilityLabel={`${tx.description || tx.type || 'Transaction'}, ${isIncome(tx) ? 'received' : 'spent'} ${currency} ${Math.abs(tx.amount || 0).toLocaleString()}`}
            >
              <MaterialCommunityIcons
                name={getTxIcon(tx) as any}
                size={24}
                color={isIncome(tx) ? COLORS.success : COLORS.error}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.txDesc}>{tx.description || tx.type || 'Transaction'}</Text>
                <Text style={styles.txMeta}>{tx.reference || ''} {tx.created_at ? new Date(tx.created_at).toLocaleDateString() : ''}</Text>
              </View>
              <Text style={[styles.txAmt, { color: isIncome(tx) ? COLORS.success : COLORS.error }]}>
                {isIncome(tx) ? '+' : '-'}{currency} {Math.abs(tx.amount || 0).toLocaleString()}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function getTxIcon(tx: any): string {
  const t = (tx.type || '').toLowerCase();
  if (t.includes('deposit') || t.includes('top')) return 'bank-transfer-in';
  if (t.includes('transfer')) return 'send';
  if (t.includes('payment') || t.includes('pay')) return 'credit-card';
  if (t.includes('withdraw')) return 'cash-minus';
  return 'swap-horizontal';
}

function isIncome(tx: any): boolean {
  const t = (tx.type || '').toLowerCase();
  return t.includes('deposit') || t.includes('top') || t.includes('receive') || t.includes('refund') || t.includes('transfer_in');
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: { paddingHorizontal: 16, paddingVertical: 16, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.gray100 },
  title: { fontSize: 28, fontWeight: '700', color: COLORS.gray900 },
  balanceCard: { marginHorizontal: 16, marginTop: 16, marginBottom: 20, borderRadius: 16, padding: 24, backgroundColor: COLORS.primary, ...SHADOWS.large },
  balanceLabel: { fontSize: 14, color: `${COLORS.white}80`, fontWeight: '500', marginBottom: 8 },
  balanceAmount: { fontSize: 40, fontWeight: '700', color: COLORS.white, marginBottom: 24 },
  cardActions: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  actionButton: { alignItems: 'center', gap: 8 },
  actionLabel: { fontSize: 12, color: COLORS.white, fontWeight: '600' },
  statsRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginBottom: 16 },
  statCard: { flex: 1, backgroundColor: COLORS.white, padding: 12, borderRadius: 12, alignItems: 'center' },
  statLabel: { fontSize: 12, color: COLORS.gray600, fontWeight: '600', marginBottom: 6 },
  statAmount: { fontSize: 16, fontWeight: '700' },
  historySection: { marginBottom: 20, backgroundColor: COLORS.white },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900, paddingHorizontal: 16, paddingVertical: 12 },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.gray100 },
  txDesc: { fontSize: 14, fontWeight: '600', color: COLORS.gray900 },
  txMeta: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  txAmt: { fontSize: 14, fontWeight: '700' },
});
