import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LineChart } from 'react-native-chart-kit';
import { COLORS, SHADOWS } from '../../constants/colors';
import { ProgressBar } from '../../components/ProgressBar';
import { TransactionItem } from '../../components/TransactionItem';

interface SavingsGoal {
  id: string;
  name: string;
  target: number;
  current: number;
  deadline: Date;
  icon: string;
}

const mockGoals: SavingsGoal[] = [
  {
    id: '1',
    name: 'Europe Trip',
    target: 5000,
    current: 3200,
    deadline: new Date(2024, 8, 15),
    icon: 'airplane',
  },
  {
    id: '2',
    name: 'Beach Vacation',
    target: 2000,
    current: 1500,
    deadline: new Date(2024, 6, 1),
    icon: 'beach',
  },
  {
    id: '3',
    name: 'Adventure Fund',
    target: 3500,
    current: 2100,
    deadline: new Date(2024, 11, 31),
    icon: 'hiking',
  },
];

const mockTransactions = [
  {
    id: '1',
    description: 'Monthly Contribution',
    amount: 500,
    type: 'income' as const,
    category: 'Savings',
    date: new Date(2024, 2, 10),
    icon: 'plus-circle',
  },
  {
    id: '2',
    description: 'Flight Booking (Europe)',
    amount: 450,
    type: 'expense' as const,
    category: 'Trip',
    date: new Date(2024, 2, 8),
    icon: 'airplane',
  },
  {
    id: '3',
    description: 'Savings Bonus',
    amount: 120,
    type: 'income' as const,
    category: 'Reward',
    date: new Date(2024, 2, 5),
    icon: 'gift',
  },
];

const chartData = {
  labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  datasets: [
    {
      data: [2000, 3200, 4100, 4800, 6200, 8240],
      color: (opacity = 1) => `rgba(15, 118, 110, ${opacity})`,
      strokeWidth: 3,
    },
  ],
};

export default function SavingsScreen() {
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalAmount, setGoalAmount] = useState('');

  const totalSavings = 8240;
  const monthlyContribution = 500;

  const handleAddGoal = () => {
    if (!goalName || !goalAmount) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    Alert.alert('Success', `Goal "${goalName}" created for $${goalAmount}`);
    setGoalName('');
    setGoalAmount('');
    setShowAddGoal(false);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Savings</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Total Savings Card */}
        <View style={styles.totalSavingsCard}>
          <View style={styles.savingsContent}>
            <Text style={styles.savingsLabel}>Total Savings</Text>
            <Text style={styles.savingsAmount}>${totalSavings}</Text>
            <Text style={styles.monthlyLabel}>
              +${monthlyContribution}/month
            </Text>
          </View>
          <View style={styles.chartContainer}>
            <LineChart
              data={chartData}
              width={300}
              height={200}
              chartConfig={{
                backgroundColor: COLORS.white,
                backgroundGradientFrom: COLORS.white,
                backgroundGradientTo: COLORS.white,
                color: () => COLORS.primary,
                barPercentage: 0.5,
                useShadowColorFromDataset: false,
              }}
              style={styles.chart}
              withDots={true}
              withInnerLines={false}
              withOuterLines={false}
            />
          </View>
        </View>

        {/* Active Goals */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Active Goals</Text>
            <Text style={styles.goalCount}>{mockGoals.length}</Text>
          </View>

          {mockGoals.map((goal) => (
            <View key={goal.id} style={styles.goalCard}>
              <View style={styles.goalHeader}>
                <View style={styles.goalIconContainer}>
                  <MaterialCommunityIcons
                    name={goal.icon}
                    size={24}
                    color={COLORS.primary}
                  />
                </View>
                <View style={styles.goalInfo}>
                  <Text style={styles.goalName}>{goal.name}</Text>
                  <Text style={styles.goalDeadline}>
                    Due {goal.deadline.toLocaleDateString()}
                  </Text>
                </View>
                <Text style={styles.goalAmount}>
                  ${goal.current.toLocaleString()} / ${goal.target.toLocaleString()}
                </Text>
              </View>

              <ProgressBar
                progress={(goal.current / goal.target) * 100}
                showPercentage={true}
                height={8}
                color={COLORS.primary}
              />
            </View>
          ))}
        </View>

        {/* Recent Transactions */}
        <View style={[styles.section, { marginBottom: 30 }]}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
          </View>

          <View style={styles.transactionList}>
            {mockTransactions.map((transaction) => (
              <TransactionItem key={transaction.id} {...transaction} />
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Floating Action Button */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowAddGoal(true)}
      >
        <MaterialCommunityIcons name="plus" size={28} color={COLORS.white} />
      </TouchableOpacity>

      {/* Add Goal Modal */}
      <Modal
        visible={showAddGoal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowAddGoal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowAddGoal(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color={COLORS.gray700}
                />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Create Savings Goal</Text>
              <View style={{ width: 24 }} />
            </View>

            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Goal Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Paris Trip"
                placeholderTextColor={COLORS.gray400}
                value={goalName}
                onChangeText={setGoalName}
              />

              <Text style={styles.inputLabel}>Target Amount</Text>
              <View style={styles.amountInput}>
                <Text style={styles.currencySymbol}>$</Text>
                <TextInput
                  style={styles.input}
                  placeholder="5000"
                  placeholderTextColor={COLORS.gray400}
                  keyboardType="decimal-pad"
                  value={goalAmount}
                  onChangeText={setGoalAmount}
                />
              </View>

              <TouchableOpacity
                style={styles.submitButton}
                onPress={handleAddGoal}
              >
                <Text style={styles.submitButtonText}>Create Goal</Text>
              </TouchableOpacity>
            </View>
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
  totalSavingsCard: {
    marginHorizontal: 16,
    marginVertical: 16,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    overflow: 'hidden',
    ...SHADOWS.medium,
  },
  savingsContent: {
    padding: 20,
    backgroundColor: `${COLORS.primary}10`,
  },
  savingsLabel: {
    fontSize: 13,
    color: COLORS.gray600,
    fontWeight: '500',
    marginBottom: 8,
  },
  savingsAmount: {
    fontSize: 32,
    fontWeight: '700',
    color: COLORS.primary,
    marginBottom: 8,
  },
  monthlyLabel: {
    fontSize: 12,
    color: COLORS.success,
    fontWeight: '600',
  },
  chartContainer: {
    alignItems: 'center',
    padding: 10,
  },
  chart: {
    marginVertical: 0,
    marginHorizontal: -10,
  },
  section: {
    backgroundColor: COLORS.white,
    marginVertical: 8,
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
  goalCount: {
    fontSize: 13,
    color: COLORS.gray500,
    fontWeight: '600',
  },
  goalCard: {
    backgroundColor: COLORS.white,
    marginHorizontal: 16,
    marginVertical: 8,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gray100,
  },
  goalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  goalIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  goalInfo: {
    flex: 1,
  },
  goalName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 2,
  },
  goalDeadline: {
    fontSize: 12,
    color: COLORS.gray500,
  },
  goalAmount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  transactionList: {
    backgroundColor: COLORS.white,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.large,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  modalForm: {
    paddingHorizontal: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.gray700,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.gray900,
    marginBottom: 16,
    backgroundColor: COLORS.gray50,
  },
  amountInput: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingLeft: 14,
    marginBottom: 20,
    backgroundColor: COLORS.gray50,
  },
  currencySymbol: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
    marginRight: 4,
  },
  submitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
});
