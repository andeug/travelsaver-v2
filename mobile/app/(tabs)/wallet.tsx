import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import LinearGradient from 'react-native-linear-gradient';
import { useRouter } from 'expo-router';
import { BarChart } from 'react-native-chart-kit';
import { COLORS, SHADOWS } from '../../constants/colors';
import { TransactionItem } from '../../components/TransactionItem';

interface Transaction {
  id: string;
  description: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: Date;
  icon: string;
}

const mockTransactions: Transaction[] = [
  {
    id: '1',
    description: 'Flight Booking',
    amount: 450,
    type: 'expense',
    category: 'Travel',
    date: new Date(2024, 2, 15),
    icon: 'airplane',
  },
  {
    id: '2',
    description: 'Monthly Salary',
    amount: 3500,
    type: 'income',
    category: 'Salary',
    date: new Date(2024, 2, 14),
    icon: 'briefcase',
  },
  {
    id: '3',
    description: 'Hotel Booking',
    amount: 280,
    type: 'expense',
    category: 'Accommodation',
    date: new Date(2024, 2, 13),
    icon: 'home-city',
  },
  {
    id: '4',
    description: 'Cashback Reward',
    amount: 125,
    type: 'income',
    category: 'Reward',
    date: new Date(2024, 2, 12),
    icon: 'gift',
  },
  {
    id: '5',
    description: 'Dining Out',
    amount: 65,
    type: 'expense',
    category: 'Food',
    date: new Date(2024, 2, 11),
    icon: 'silverware-fork-knife',
  },
  {
    id: '6',
    description: 'Transport',
    amount: 45,
    type: 'expense',
    category: 'Travel',
    date: new Date(2024, 2, 10),
    icon: 'car',
  },
  {
    id: '7',
    description: 'Shopping',
    amount: 180,
    type: 'expense',
    category: 'Shopping',
    date: new Date(2024, 2, 9),
    icon: 'shopping-bag',
  },
];

const chartData = {
  labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
  datasets: [
    {
      data: [1200, 1900, 1600, 2100],
      color: (opacity = 1) => `rgba(15, 118, 110, ${opacity})`,
    },
  ],
};

// Group transactions by date
const groupTransactionsByDate = (transactions: Transaction[]) => {
  const grouped: { [key: string]: Transaction[] } = {};

  transactions.forEach((transaction) => {
    const dateKey = transaction.date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    if (!grouped[dateKey]) {
      grouped[dateKey] = [];
    }
    grouped[dateKey].push(transaction);
  });

  return grouped;
};

export default function WalletScreen() {
  const router = useRouter();
  const [balance, setBalance] = useState(2500.50);

  const groupedTransactions = groupTransactionsByDate(mockTransactions);
  const dateKeys = Object.keys(groupedTransactions).sort(
    (a, b) => new Date(b).getTime() - new Date(a).getTime()
  );

  const totalExpense = mockTransactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalIncome = mockTransactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Wallet</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Balance Card */}
        <LinearGradient
          colors={COLORS.gradientPrimary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.balanceCard}
        >
          <Text style={styles.balanceLabel}>Available Balance</Text>
          <Text style={styles.balanceAmount}>${balance.toFixed(2)}</Text>

          <View style={styles.cardActions}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => router.push('/wallet/topup')}
            >
              <MaterialCommunityIcons
                name="plus-circle"
                size={24}
                color={COLORS.white}
              />
              <Text style={styles.actionLabel}>Top Up</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionButton}>
              <MaterialCommunityIcons
                name="send"
                size={24}
                color={COLORS.white}
              />
              <Text style={styles.actionLabel}>Send</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionButton}>
              <MaterialCommunityIcons
                name="credit-card"
                size={24}
                color={COLORS.white}
              />
              <Text style={styles.actionLabel}>Pay</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        {/* Monthly Spending Chart */}
        <View style={styles.chartSection}>
          <Text style={styles.sectionTitle}>Monthly Spending</Text>
          <View style={styles.chartContainer}>
            <BarChart
              data={chartData}
              width={340}
              height={220}
              chartConfig={{
                backgroundColor: COLORS.white,
                backgroundGradientFrom: COLORS.white,
                backgroundGradientTo: COLORS.white,
                color: () => COLORS.primary,
                barPercentage: 0.6,
                useShadowColorFromDataset: false,
                fillShadowGradient: COLORS.primaryLight,
                fillShadowGradientOpacity: 0.4,
              }}
              style={styles.chart}
            />
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Total Income</Text>
              <Text style={[styles.statAmount, { color: COLORS.success }]}>
                +${totalIncome}
              </Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Total Expense</Text>
              <Text style={[styles.statAmount, { color: COLORS.error }]}>
                -${totalExpense}
              </Text>
            </View>
          </View>
        </View>

        {/* Transaction History */}
        <View style={styles.historySection}>
          <Text style={styles.sectionTitle}>Transaction History</Text>

          {dateKeys.map((dateKey) => (
            <View key={dateKey}>
              <Text style={styles.dateHeader}>{dateKey}</Text>
              {groupedTransactions[dateKey].map((transaction) => (
                <TransactionItem
                  key={transaction.id}
                  {...transaction}
                />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.gray50,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  balanceCard: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 20,
    borderRadius: 16,
    padding: 24,
    ...SHADOWS.large,
  },
  balanceLabel: {
    fontSize: 14,
    color: `${COLORS.white}80`,
    fontWeight: '500',
    marginBottom: 8,
  },
  balanceAmount: {
    fontSize: 40,
    fontWeight: '700',
    color: COLORS.white,
    marginBottom: 24,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  actionButton: {
    alignItems: 'center',
    gap: 8,
  },
  actionLabel: {
    fontSize: 12,
    color: COLORS.white,
    fontWeight: '600',
  },
  chartSection: {
    backgroundColor: COLORS.white,
    paddingVertical: 20,
    marginVertical: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  chartContainer: {
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  chart: {
    marginVertical: 0,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.gray50,
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.gray600,
    fontWeight: '600',
    marginBottom: 6,
  },
  statAmount: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
  },
  historySection: {
    marginTop: 8,
    marginBottom: 20,
    backgroundColor: COLORS.white,
  },
  dateHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.gray600,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    backgroundColor: COLORS.gray50,
  },
});
