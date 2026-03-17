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
import { useTheme } from '../../contexts/ThemeContext';
import { useWalletStore } from '../../stores/walletStore';
import { ErrorFallback } from '../../components/ErrorFallback';

export default function WalletScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const {
    balance,
    currency,
    transactions,
    isLoading,
    error: walletError,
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
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (walletError && transactions.length === 0 && balance === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Wallet</Text>
        </View>
        <ErrorFallback
          message={walletError}
          onRetry={() => refreshWallet()}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]}>Wallet</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        <View style={styles.balanceCard} accessibilityLabel={`Available balance: ${currency} ${balance.toLocaleString()}`}>
          <Text style={styles.balanceLabel}>Available Balance</Text>
          <Text style={styles.balanceAmount}>{currency} {balance.toLocaleString()}</Text>

          <View style={styles.cardActions}>
            <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/wallet/topup')}>
              <MaterialCommunityIcons name="plus-circle" size={24} color="#FFFFFF" />
              <Text style={styles.actionLabel}>Top Up</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/wallet/send')}>
              <MaterialCommunityIcons name="send" size={24} color="#FFFFFF" />
              <Text style={styles.actionLabel}>Send</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/wallet/pay')}>
              <MaterialCommunityIcons name="credit-card" size={24} color="#FFFFFF" />
              <Text style={styles.actionLabel}>Pay</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Summary */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Total Income</Text>
            <Text style={[styles.statAmount, { color: COLORS.success }]}>+{currency} {totalIncome.toLocaleString()}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Total Expense</Text>
            <Text style={[styles.statAmount, { color: COLORS.error }]}>-{currency} {totalExpense.toLocaleString()}</Text>
          </View>
        </View>

        {/* Transaction History */}
        <View style={[styles.historySection, { backgroundColor: theme.surface }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Transaction History</Text>
          {transactions.length === 0 ? (
            <Text style={{ padding: 16, color: theme.textSecondary, textAlign: 'center' }}>No transactions yet</Text>
          ) : transactions.map((tx) => (
            <View
              key={tx.id}
              style={[styles.txRow, { borderBottomColor: theme.border }]}
              accessibilityLabel={`${tx.description || tx.type || 'Transaction'}, ${isIncome(tx) ? 'received' : 'spent'} ${currency} ${Math.abs(tx.amount || 0).toLocaleString()}`}
            >
              <MaterialCommunityIcons
                name={getTxIcon(tx) as any}
                size={24}
                color={isIncome(tx) ? COLORS.success : COLORS.error}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.txDesc, { color: theme.text }]}>{tx.description || tx.type || 'Transaction'}</Text>
                <Text style={[styles.txMeta, { color: theme.textSecondary }]}>{tx.reference || ''} {tx.created_at ? new Date(tx.created_at).toLocaleDateString() : ''}</Text>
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
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1 },
  title: { fontSize: 28, fontWeight: '700' },
  balanceCard: { marginHorizontal: 16, marginTop: 16, marginBottom: 20, borderRadius: 16, padding: 24, backgroundColor: COLORS.primary, ...SHADOWS.large },
  balanceLabel: { fontSize: 14, color: '#FFFFFF80', fontWeight: '500', marginBottom: 8 },
  balanceAmount: { fontSize: 40, fontWeight: '700', color: '#FFFFFF', marginBottom: 24 },
  cardActions: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  actionButton: { alignItems: 'center', gap: 8 },
  actionLabel: { fontSize: 12, color: '#FFFFFF', fontWeight: '600' },
  statsRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginBottom: 16 },
  statCard: { flex: 1, padding: 12, borderRadius: 12, alignItems: 'center' },
  statLabel: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  statAmount: { fontSize: 16, fontWeight: '700' },
  historySection: { marginBottom: 20 },
  sectionTitle: { fontSize: 18, fontWeight: '700', paddingHorizontal: 16, paddingVertical: 12 },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  txDesc: { fontSize: 14, fontWeight: '600' },
  txMeta: { fontSize: 12, marginTop: 2 },
  txAmt: { fontSize: 14, fontWeight: '700' },
});
