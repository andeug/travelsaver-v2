import React, { useState, useEffect, useCallback } from 'react';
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
import { COLORS, SHADOWS } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { ApiClient } from '../../services/api';
import { useWalletStore } from '../../stores/walletStore';
import { useNotificationsStore } from '../../stores/notificationsStore';

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const walletBalance = useWalletStore((s) => s.balance);
  const walletCurrency = useWalletStore((s) => s.currency);
  const walletTransactions = useWalletStore((s) => s.transactions);
  const refreshWallet = useWalletStore((s) => s.refreshWallet);
  const unreadCount = useNotificationsStore((s) => s.unreadCount);
  const getUnreadCount = useNotificationsStore((s) => s.getUnreadCount);

  const [totalSavings, setTotalSavings] = useState(0);
  const [destinations, setDestinations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [, destRes, , savingsRes] = await Promise.all([
        refreshWallet(),
        ApiClient.get<any>('/destinations?limit=4&sort_by=popularity'),
        getUnreadCount(),
        ApiClient.get<any>('/savings'),
      ]);

      if (destRes.success && destRes.data) {
        const items = destRes.data.items || destRes.data || [];
        setDestinations(Array.isArray(items) ? items.slice(0, 4) : []);
      }

      if (savingsRes.success && savingsRes.data) {
        const goals = savingsRes.data.items || savingsRes.data || [];
        if (Array.isArray(goals)) {
          const total = goals.reduce((sum: number, g: any) => sum + (g.current_amount || 0), 0);
          setTotalSavings(total);
        }
      }
    } catch (e) {
      console.error('Home fetch error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshWallet, getUnreadCount]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const onRefresh = () => { setRefreshing(true); fetchData(); };

  const transactions = walletTransactions.slice(0, 5);

  const getTxIcon = (tx: any): string => {
    const t = (tx.transaction_type || tx.type || '').toLowerCase();
    if (t.includes('deposit') || t.includes('top')) return 'bank-transfer-in';
    if (t.includes('transfer')) return 'send';
    if (t.includes('payment') || t.includes('pay')) return 'credit-card';
    if (t.includes('withdraw')) return 'cash-minus';
    return 'swap-horizontal';
  };

  const isTxIncome = (tx: any): boolean => {
    const t = (tx.transaction_type || tx.type || '').toLowerCase();
    return t.includes('deposit') || t.includes('top') || t.includes('receive') || t.includes('refund');
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Welcome back, {user?.name || 'Traveler'}!</Text>
            <Text style={styles.subheading}>Ready for your next adventure?</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <TouchableOpacity onPress={() => router.push('/notifications')} style={{ position: 'relative' }}>
              <MaterialCommunityIcons name="bell-outline" size={28} color={COLORS.primary} />
              {unreadCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/chat')}>
              <MaterialCommunityIcons name="chat" size={28} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.balanceCard}>
          <View style={styles.balanceContent}>
            <View>
              <Text style={styles.balanceLabel}>Wallet Balance</Text>
              <Text style={styles.balanceAmount}>{walletCurrency} {walletBalance.toLocaleString()}</Text>
            </View>
            <View>
              <Text style={styles.savingsLabel}>Total Savings</Text>
              <Text style={styles.savingsAmount}>{walletCurrency} {totalSavings.toLocaleString()}</Text>
            </View>
          </View>
        </View>

        <View style={styles.quickActions}>
          <QuickActionButton icon="airplane-takeoff" label="Book Trip" onPress={() => router.push('/(tabs)/destinations')} />
          <QuickActionButton icon="piggy-bank" label="Save" onPress={() => router.push('/(tabs)/savings')} />
          <QuickActionButton icon="plus-circle" label="Top Up" onPress={() => router.push('/wallet/topup')} />
          <QuickActionButton icon="robot" label="AI Plan" onPress={() => router.push('/ai-planner')} />
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Popular Destinations</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/destinations')}>
              <Text style={styles.seeAllLink}>Explore all</Text>
            </TouchableOpacity>
          </View>
          {destinations.length === 0 ? (
            <Text style={{ paddingHorizontal: 16, color: COLORS.gray500 }}>No destinations loaded</Text>
          ) : destinations.map((item: any) => (
            <TouchableOpacity key={item.id} style={styles.destinationRow} onPress={() => router.push('/(tabs)/destinations')}>
              <MaterialCommunityIcons name="map-marker" size={24} color={COLORS.primary} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.destinationName}>{item.name}</Text>
                <Text style={styles.destinationCountry}>{item.country}</Text>
              </View>
              <Text style={styles.destinationPrice}>From KES {(item.price_from || 0).toLocaleString()}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.section, { marginBottom: 30 }]}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/wallet')}>
              <Text style={styles.seeAllLink}>See all</Text>
            </TouchableOpacity>
          </View>
          {transactions.length === 0 ? (
            <Text style={{ paddingHorizontal: 16, color: COLORS.gray500 }}>No recent transactions</Text>
          ) : transactions.map((tx: any) => (
            <View key={tx.id} style={styles.transactionRow}>
              <MaterialCommunityIcons
                name={getTxIcon(tx) as any}
                size={24}
                color={isTxIncome(tx) ? COLORS.success : COLORS.error}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.txDescription}>{tx.description || tx.transaction_type || 'Transaction'}</Text>
                <Text style={styles.txCategory}>{tx.reference || tx.status || ''}</Text>
              </View>
              <Text style={[styles.txAmount, { color: isTxIncome(tx) ? COLORS.success : COLORS.error }]}>
                {isTxIncome(tx) ? '+' : '-'}{walletCurrency} {Math.abs(tx.amount || 0).toLocaleString()}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const QuickActionButton: React.FC<{ icon: string; label: string; onPress: () => void }> = ({ icon, label, onPress }) => (
  <TouchableOpacity style={styles.quickActionButton} onPress={onPress} activeOpacity={0.7}>
    <View style={styles.quickActionIcon}>
      <MaterialCommunityIcons name={icon as any} size={28} color={COLORS.primary} />
    </View>
    <Text style={styles.quickActionLabel}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: { paddingHorizontal: 16, paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.white },
  greeting: { fontSize: 20, fontWeight: '700', color: COLORS.gray900, marginBottom: 4 },
  subheading: { fontSize: 13, color: COLORS.gray500 },
  balanceCard: { marginHorizontal: 16, marginTop: 16, borderRadius: 16, padding: 20, backgroundColor: COLORS.primary, ...SHADOWS.large },
  balanceContent: { flexDirection: 'row', justifyContent: 'space-between' },
  balanceLabel: { fontSize: 12, color: `${COLORS.white}80`, fontWeight: '500', marginBottom: 8 },
  balanceAmount: { fontSize: 28, fontWeight: '700', color: COLORS.white },
  savingsLabel: { fontSize: 12, color: `${COLORS.white}80`, fontWeight: '500', marginBottom: 8 },
  savingsAmount: { fontSize: 28, fontWeight: '700', color: COLORS.white },
  quickActions: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 16, marginVertical: 20, backgroundColor: COLORS.white, paddingVertical: 16 },
  quickActionButton: { alignItems: 'center', gap: 8 },
  quickActionIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: `${COLORS.primary}10`, justifyContent: 'center', alignItems: 'center' },
  quickActionLabel: { fontSize: 12, fontWeight: '600', color: COLORS.gray700 },
  section: { marginVertical: 16, backgroundColor: COLORS.white, paddingVertical: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },
  seeAllLink: { fontSize: 13, color: COLORS.primary, fontWeight: '600' },
  destinationRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.gray100 },
  destinationName: { fontSize: 15, fontWeight: '600', color: COLORS.gray900 },
  destinationCountry: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  destinationPrice: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  transactionRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.gray100 },
  txDescription: { fontSize: 14, fontWeight: '600', color: COLORS.gray900 },
  txCategory: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  txAmount: { fontSize: 14, fontWeight: '700' },
  notifBadge: { position: 'absolute', top: -4, right: -6, backgroundColor: COLORS.error, borderRadius: 10, minWidth: 18, height: 18, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, borderWidth: 1.5, borderColor: COLORS.white },
  notifBadgeText: { color: COLORS.white, fontSize: 10, fontWeight: '700' },
});
