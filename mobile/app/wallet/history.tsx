import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../../constants/colors';
import { useTheme } from '../../contexts/ThemeContext';
import { useWalletStore } from '../../stores/walletStore';

const TYPE_CONFIG: Record<string, { icon: string; color: string; label: string }> = {
  top_up: { icon: 'arrow-down-circle', color: COLORS.success, label: 'Top Up' },
  payment: { icon: 'arrow-up-circle', color: COLORS.error, label: 'Payment' },
  transfer_in: { icon: 'arrow-down-left', color: COLORS.success, label: 'Received' },
  transfer_out: { icon: 'arrow-up-right', color: COLORS.error, label: 'Sent' },
  refund: { icon: 'undo', color: COLORS.success, label: 'Refund' },
  cashback: { icon: 'gift', color: COLORS.success, label: 'Cashback' },
  savings_deposit: { icon: 'piggy-bank', color: COLORS.error, label: 'To Savings' },
  savings_withdraw: { icon: 'piggy-bank-outline', color: COLORS.success, label: 'From Savings' },
};

const FILTERS = ['all', 'top_up', 'payment', 'transfer_in', 'transfer_out', 'refund'];

export default function WalletHistoryScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { transactions, fetchTransactions, isLoading } = useWalletStore();
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);

  useEffect(() => { fetchTransactions(0); }, []);

  const refresh = useCallback(async () => {
    setPage(0);
    await fetchTransactions(0);
  }, [fetchTransactions]);

  const loadMore = useCallback(() => {
    const next = page + 1;
    setPage(next);
    fetchTransactions(next);
  }, [page, fetchTransactions]);

  const filtered = filter === 'all'
    ? transactions
    : transactions.filter((t: any) => t.type === filter);

  const formatDate = (d: string) => {
    if (!d) return '';
    const date = new Date(d);
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const formatTime = (d: string) => {
    if (!d) return '';
    return new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const isIncome = (type: string) => ['top_up', 'transfer_in', 'refund', 'cashback', 'savings_withdraw'].includes(type);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Transaction History</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* Filters */}
      <FlatList
        horizontal
        data={FILTERS}
        keyExtractor={(item) => item}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => setFilter(item)}
            style={[styles.filterChip, {
              backgroundColor: filter === item ? COLORS.primary : theme.card,
              borderColor: filter === item ? COLORS.primary : theme.border,
            }]}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: filter === item ? COLORS.white : theme.textSecondary }}>
              {item === 'all' ? 'All' : (TYPE_CONFIG[item]?.label || item)}
            </Text>
          </TouchableOpacity>
        )}
      />

      {/* Transaction List */}
      <FlatList
        data={filtered}
        keyExtractor={(item: any, i) => item.id || `tx-${i}`}
        contentContainerStyle={{ padding: 16, paddingTop: 0 }}
        refreshControl={<RefreshControl refreshing={isLoading && page === 0} onRefresh={refresh} tintColor={COLORS.primary} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.3}
        ListEmptyComponent={() => (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <MaterialCommunityIcons name="receipt" size={48} color={theme.textSecondary} />
            <Text style={{ color: theme.textSecondary, marginTop: 8 }}>No transactions found</Text>
          </View>
        )}
        renderItem={({ item: tx }: any) => {
          const config = TYPE_CONFIG[tx.type] || { icon: 'swap-horizontal', color: COLORS.gray500, label: tx.type };
          const income = isIncome(tx.type);
          return (
            <View style={[styles.txRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={[styles.txIcon, { backgroundColor: `${config.color}15` }]}>
                <MaterialCommunityIcons name={config.icon as any} size={22} color={config.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.txLabel, { color: theme.text }]}>{config.label}</Text>
                <Text style={{ fontSize: 12, color: theme.textSecondary }} numberOfLines={1}>
                  {tx.description || tx.reference || ''}
                </Text>
                <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 2 }}>
                  {formatDate(tx.created_at)} {formatTime(tx.created_at)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.txAmount, { color: income ? COLORS.success : theme.text }]}>
                  {income ? '+' : '-'}KES {Math.abs(tx.amount || 0).toLocaleString()}
                </Text>
                {tx.balance_after != null && (
                  <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                    Bal: KES {tx.balance_after.toLocaleString()}
                  </Text>
                )}
              </View>
            </View>
          );
        }}
        ListFooterComponent={() => isLoading && page > 0 ? (
          <ActivityIndicator style={{ padding: 16 }} color={COLORS.primary} />
        ) : null}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '700' },
  filterChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1,
  },
  txRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 14, borderRadius: 12, marginBottom: 8, borderWidth: 1,
  },
  txIcon: {
    width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center',
  },
  txLabel: { fontSize: 14, fontWeight: '600' },
  txAmount: { fontSize: 15, fontWeight: '700' },
});
