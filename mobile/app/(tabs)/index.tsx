import React from 'react';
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
import { COLORS, SHADOWS } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { DestinationCard } from '../../components/DestinationCard';
import { TransactionItem } from '../../components/TransactionItem';

const mockDestinations = [
  {
    id: '1',
    name: 'Bali Beach',
    country: 'Indonesia',
    image: 'https://images.unsplash.com/photo-1537225228614-b4fad34a0b19?w=400',
    rating: 4.8,
    reviewCount: 324,
    price: 120,
  },
  {
    id: '2',
    name: 'Santorini',
    country: 'Greece',
    image: 'https://images.unsplash.com/photo-1570077189670-e3a8d69ac5ff?w=400',
    rating: 4.9,
    reviewCount: 512,
    price: 180,
  },
  {
    id: '3',
    name: 'Tokyo City',
    country: 'Japan',
    image: 'https://images.unsplash.com/photo-1540959375944-7049f642e9a5?w=400',
    rating: 4.7,
    reviewCount: 648,
    price: 150,
  },
];

const mockTransactions = [
  {
    id: '1',
    description: 'Flight Booking',
    amount: 450,
    type: 'expense' as const,
    category: 'Travel',
    date: new Date(2024, 2, 10),
    icon: 'airplane',
  },
  {
    id: '2',
    description: 'Monthly Savings',
    amount: 500,
    type: 'income' as const,
    category: 'Deposit',
    date: new Date(2024, 2, 9),
    icon: 'bank-transfer-in',
  },
  {
    id: '3',
    description: 'Hotel Booking',
    amount: 280,
    type: 'expense' as const,
    category: 'Accommodation',
    date: new Date(2024, 2, 8),
    icon: 'home-city',
  },
  {
    id: '4',
    description: 'Trip Cashback',
    amount: 75,
    type: 'income' as const,
    category: 'Reward',
    date: new Date(2024, 2, 7),
    icon: 'cash-back',
  },
  {
    id: '5',
    description: 'Restaurant',
    amount: 65,
    type: 'expense' as const,
    category: 'Dining',
    date: new Date(2024, 2, 6),
    icon: 'silverware-fork-knife',
  },
];

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const walletBalance = 2500.50;
  const totalSavings = 8240.00;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>
              Welcome back, {user?.name || 'Traveler'}! 👋
            </Text>
            <Text style={styles.subheading}>Ready for your next adventure?</Text>
          </View>
          <TouchableOpacity>
            <MaterialCommunityIcons
              name="bell"
              size={28}
              color={COLORS.primary}
            />
          </TouchableOpacity>
        </View>

        {/* Balance Summary Card */}
        <LinearGradient
          colors={COLORS.gradientPrimary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.balanceCard}
        >
          <View style={styles.balanceContent}>
            <View>
              <Text style={styles.balanceLabel}>Wallet Balance</Text>
              <Text style={styles.balanceAmount}>${walletBalance}</Text>
            </View>
            <View>
              <Text style={styles.savingsLabel}>Total Savings</Text>
              <Text style={styles.savingsAmount}>${totalSavings}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <QuickActionButton
            icon="airplane-takeoff"
            label="Book Trip"
            onPress={() => router.push('/(tabs)/destinations')}
          />
          <QuickActionButton
            icon="piggy-bank"
            label="Save"
            onPress={() => router.push('/(tabs)/savings')}
          />
          <QuickActionButton
            icon="plus-circle"
            label="Top Up"
            onPress={() => router.push('/wallet/topup')}
          />
          <QuickActionButton
            icon="robot"
            label="AI Plan"
            onPress={() => router.push('/ai-planner')}
          />
        </View>

        {/* Upcoming Trips */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Upcoming Trips</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/profile')}>
              <Text style={styles.seeAllLink}>See all</Text>
            </TouchableOpacity>
          </View>
          <FlatList
            data={mockDestinations.slice(0, 2)}
            horizontal
            scrollEnabled={true}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => (
              <DestinationCard
                {...item}
                compact
                onPress={() => router.push(`/destination/${item.id}`)}
              />
            )}
            keyExtractor={(item) => item.id}
          />
        </View>

        {/* AI Recommendations */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recommended for You</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/destinations')}>
              <Text style={styles.seeAllLink}>Explore all</Text>
            </TouchableOpacity>
          </View>
          <FlatList
            data={mockDestinations}
            scrollEnabled={false}
            renderItem={({ item }) => (
              <View style={styles.destinationItemWrapper}>
                <DestinationCard
                  {...item}
                  onPress={() => router.push(`/destination/${item.id}`)}
                />
              </View>
            )}
            keyExtractor={(item) => item.id}
          />
        </View>

        {/* Recent Transactions */}
        <View style={[styles.section, { marginBottom: 30 }]}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/wallet')}>
              <Text style={styles.seeAllLink}>See all</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.transactionList}>
            {mockTransactions.slice(0, 5).map((transaction) => (
              <TransactionItem key={transaction.id} {...transaction} />
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const QuickActionButton: React.FC<{
  icon: string;
  label: string;
  onPress: () => void;
}> = ({ icon, label, onPress }) => (
  <TouchableOpacity
    style={styles.quickActionButton}
    onPress={onPress}
    activeOpacity={0.7}
  >
    <View style={styles.quickActionIcon}>
      <MaterialCommunityIcons name={icon} size={28} color={COLORS.primary} />
    </View>
    <Text style={styles.quickActionLabel}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.gray50,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.white,
  },
  greeting: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 4,
  },
  subheading: {
    fontSize: 13,
    color: COLORS.gray500,
  },
  balanceCard: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 16,
    padding: 20,
    ...SHADOWS.large,
  },
  balanceContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  balanceLabel: {
    fontSize: 12,
    color: `${COLORS.white}80`,
    fontWeight: '500',
    marginBottom: 8,
  },
  balanceAmount: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.white,
  },
  savingsLabel: {
    fontSize: 12,
    color: `${COLORS.white}80`,
    fontWeight: '500',
    marginBottom: 8,
  },
  savingsAmount: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.white,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 16,
    marginVertical: 20,
    backgroundColor: COLORS.white,
    paddingVertical: 16,
  },
  quickActionButton: {
    alignItems: 'center',
    gap: 8,
  },
  quickActionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.gray700,
  },
  section: {
    marginVertical: 16,
    backgroundColor: COLORS.white,
    paddingVertical: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  seeAllLink: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '600',
  },
  destinationItemWrapper: {
    paddingHorizontal: 8,
  },
  transactionList: {
    backgroundColor: COLORS.white,
  },
});
