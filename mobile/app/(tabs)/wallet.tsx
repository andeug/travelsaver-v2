import React, { useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { SHADOWS } from '../../constants/colors';
import { useTheme } from '../../contexts/ThemeContext';
import { useWalletStore } from '../../stores/walletStore';
import { ErrorFallback } from '../../components/ErrorFallback';
import { SkeletonLoader } from '../../components/SkeletonLoader';
import { EmptyState } from '../../components/EmptyState';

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

function getDateGroup(dateStr: string): string {
  if (!dateStr) return 'Earlier';
  const txDate = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (txDate >= today) return 'Today';
  if (txDate >= yesterday) return 'Yesterday';
  return 'Earlier';
}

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
  const [balanceVisible, setBalanceVisible] = React.useState(true);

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

  const groupedTransactions = useMemo(() => {
    const groups: { title: string; data: any[] }[] = [];
    const groupMap: Record<string, any[]> = {};
    const order = ['Today', 'Yesterday', 'Earlier'];

    transactions.forEach(tx => {
      const group = getDateGroup(tx.created_at);
      if (!groupMap[group]) groupMap[group] = [];
      groupMap[group].push(tx);
    });

    order.forEach(key => {
      if (groupMap[key] && groupMap[key].length > 0) {
        groups.push({ title: key, data: groupMap[key] });
      }
    });

    return groups;
  }, [transactions]);

  const quickActions = [
    { label: 'Top Up', icon: 'plus-circle' as const, route: '/wallet/topup', color: theme.primary },
    { label: 'Send', icon: 'send' as const, route: '/wallet/send', color: '#3B82F6' },
    { label: 'Pay', icon: 'credit-card' as const, route: '/wallet/pay', color: '#8B5CF6' },
    { label: 'History', icon: 'history' as const, route: '/wallet/history' as any, color: '#F59E0B' },
  ];

  if (isLoading && transactions.length === 0 && balance === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Wallet</Text>
        </View>
        <View style={{ padding: 16 }}>
          <SkeletonLoader width="100%" height={180} borderRadius={16} />
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
            <SkeletonLoader width="48%" height={70} borderRadius={12} />
            <SkeletonLoader width="48%" height={70} borderRadius={12} />
          </View>
          <View style={{ marginTop: 16 }}>
            <SkeletonLoader variant="list-item" count={4} />
          </View>
        </View>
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
        {/* Balance Card with Gradient */}
        <LinearGradient
          colors={['#0F766E', '#14B8A6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.balanceCard}
        >
          <View accessibilityLabel={`Available balance: ${currency} ${balance.toLocaleString()}`}>
            <View style={styles.balanceLabelRow}>
              <Text style={styles.balanceLabel}>Available Balance</Text>
              <TouchableOpacity
                onPress={() => {
                  setBalanceVisible((v) => !v);
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityLabel={balanceVisible ? 'Hide balance' : 'Show balance'}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons
                  name={balanceVisible ? 'eye-outline' : 'eye-off-outline'}
                  size={20}
                  color="#FFFFFF90"
                />
              </TouchableOpacity>
            </View>
            <Text style={styles.balanceAmount}>
              {balanceVisible ? `${currency} ${balance.toLocaleString()}` : `${currency} ${'\u2022\u2022\u2022\u2022\u2022\u2022'}`}
            </Text>
            <Text style={styles.cardNumber}>{'\u2022\u2022\u2022\u2022'}  {'\u2022\u2022\u2022\u2022'}  {'\u2022\u2022\u2022\u2022'}  4832</Text>
          </View>
        </LinearGradient>

        {/* Quick Actions */}
        <View style={styles.quickActionsRow}>
          {quickActions.map((action) => (
            <TouchableOpacity
              key={action.label}
              style={styles.quickActionItem}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (action.route) router.push(action.route as any);
              }}
              activeOpacity={0.7}
              accessibilityLabel={action.label}
              accessibilityRole="button"
            >
              <View style={[styles.quickActionCircle, { backgroundColor: action.color + '15' }]}>
                <MaterialCommunityIcons name={action.icon} size={24} color={action.color} />
              </View>
              <Text style={[styles.quickActionLabel, { color: theme.text }]}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Summary Stats */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: theme.surface }]}>
            <View style={[styles.statIconCircle, { backgroundColor: theme.success + '15' }]}>
              <MaterialCommunityIcons name="arrow-down-circle" size={20} color={theme.success} />
            </View>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Total Income</Text>
            <Text style={[styles.statAmount, { color: theme.success }]}>+{currency} {totalIncome.toLocaleString()}</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: theme.surface }]}>
            <View style={[styles.statIconCircle, { backgroundColor: theme.error + '15' }]}>
              <MaterialCommunityIcons name="arrow-up-circle" size={20} color={theme.error} />
            </View>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Total Expense</Text>
            <Text style={[styles.statAmount, { color: theme.error }]}>-{currency} {totalExpense.toLocaleString()}</Text>
          </View>
        </View>

        {/* Income vs Expense Visual Bar */}
        {(totalIncome > 0 || totalExpense > 0) && (
          <View style={[styles.spendingBar, { backgroundColor: theme.surface }]}>
            <Text style={[styles.spendingBarLabel, { color: theme.textSecondary }]}>Income vs Spending</Text>
            <View style={styles.spendingBarTrack}>
              <View
                style={[
                  styles.spendingBarFillIncome,
                  { flex: totalIncome / (totalIncome + totalExpense || 1) },
                ]}
              />
              <View
                style={[
                  styles.spendingBarFillExpense,
                  { flex: totalExpense / (totalIncome + totalExpense || 1) },
                ]}
              />
            </View>
            <View style={styles.spendingBarLegend}>
              <View style={styles.spendingBarLegendItem}>
                <View style={[styles.spendingBarDot, { backgroundColor: theme.success }]} />
                <Text style={[styles.spendingBarLegendText, { color: theme.textSecondary }]}>Income</Text>
              </View>
              <View style={styles.spendingBarLegendItem}>
                <View style={[styles.spendingBarDot, { backgroundColor: theme.error }]} />
                <Text style={[styles.spendingBarLegendText, { color: theme.textSecondary }]}>Spending</Text>
              </View>
            </View>
          </View>
        )}

        {/* Transaction History */}
        <View style={[styles.historySection, { backgroundColor: theme.surface }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Transaction History</Text>
          {transactions.length === 0 ? (
            <EmptyState
              icon="swap-horizontal"
              title="No Transactions Yet"
              description="Your transaction history will appear here once you start using your wallet."
            />
          ) : (
            groupedTransactions.map((group) => (
              <View key={group.title}>
                <Text style={[styles.dateGroupTitle, { color: theme.textSecondary, backgroundColor: theme.background }]}>
                  {group.title}
                </Text>
                {group.data.map((tx) => (
                  <View
                    key={tx.id}
                    style={[styles.txRow, { borderBottomColor: theme.border }]}
                    accessibilityLabel={`${tx.description || tx.type || 'Transaction'}, ${isIncome(tx) ? 'received' : 'spent'} ${currency} ${Math.abs(tx.amount || 0).toLocaleString()}`}
                  >
                    <View style={[styles.txIconCircle, { backgroundColor: isIncome(tx) ? theme.success + '15' : theme.error + '15' }]}>
                      <MaterialCommunityIcons
                        name={getTxIcon(tx) as any}
                        size={20}
                        color={isIncome(tx) ? theme.success : theme.error}
                      />
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={[styles.txDesc, { color: theme.text }]}>{tx.description || tx.type || 'Transaction'}</Text>
                      <Text style={[styles.txMeta, { color: theme.textSecondary }]}>
                        {tx.reference || ''}{tx.reference && tx.created_at ? ' \u00B7 ' : ''}{tx.created_at ? new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                      </Text>
                    </View>
                    <Text style={[styles.txAmt, { color: isIncome(tx) ? theme.success : theme.error }]}>
                      {isIncome(tx) ? '+' : '-'}{currency} {Math.abs(tx.amount || 0).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1 },
  title: { fontSize: 28, fontWeight: '700' },
  balanceCard: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 24,
    ...SHADOWS.large,
  },
  balanceLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  balanceLabel: { fontSize: 14, color: '#FFFFFF90', fontWeight: '500' },
  balanceAmount: { fontSize: 40, fontWeight: '700', color: '#FFFFFF', marginBottom: 8 },
  cardNumber: { fontSize: 14, color: '#FFFFFF60', fontWeight: '500', letterSpacing: 2, marginTop: 8 },
  quickActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  quickActionItem: { alignItems: 'center', gap: 8 },
  quickActionCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionLabel: { fontSize: 12, fontWeight: '600' },
  statsRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginBottom: 16 },
  statCard: { flex: 1, padding: 14, borderRadius: 12, alignItems: 'center', gap: 6 },
  statIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  statLabel: { fontSize: 12, fontWeight: '600' },
  statAmount: { fontSize: 16, fontWeight: '700' },
  spendingBar: { marginHorizontal: 16, marginBottom: 16, padding: 14, borderRadius: 12 },
  spendingBarLabel: { fontSize: 12, fontWeight: '600', marginBottom: 8 },
  spendingBarTrack: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden' },
  spendingBarFillIncome: { backgroundColor: '#10B981', borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
  spendingBarFillExpense: { backgroundColor: '#EF4444', borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  spendingBarLegend: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 8 },
  spendingBarLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  spendingBarDot: { width: 8, height: 8, borderRadius: 4 },
  spendingBarLegendText: { fontSize: 11, fontWeight: '600' },
  historySection: { marginBottom: 20, borderRadius: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700', paddingHorizontal: 16, paddingVertical: 12 },
  dateGroupTitle: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  txIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  txDesc: { fontSize: 14, fontWeight: '600' },
  txMeta: { fontSize: 12, marginTop: 2 },
  txAmt: { fontSize: 14, fontWeight: '700' },
});
