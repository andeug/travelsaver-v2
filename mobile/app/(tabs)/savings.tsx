import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../../constants/colors';
import { ApiClient } from '../../services/api';
import { useTheme } from '../../contexts/ThemeContext';
import { useWalletStore } from '../../stores/walletStore';
import { useRefreshControl } from '../../hooks/useRefreshControl';
import { ErrorFallback } from '../../components/ErrorFallback';
import { SkeletonLoader } from '../../components/SkeletonLoader';
import { EmptyState } from '../../components/EmptyState';
import { AnimatedNumber } from '../../components/AnimatedNumber';

function getProgressColor(progress: number): string {
  if (progress >= 70) return '#10B981';
  if (progress >= 30) return '#F59E0B';
  return '#EF4444';
}

function getMotivationalText(progress: number): string {
  if (progress >= 100) return 'Goal reached!';
  if (progress >= 80) return 'Almost there!';
  if (progress >= 30) return 'Keep going!';
  return 'Just started!';
}

export default function SavingsScreen() {
  const { theme } = useTheme();
  const refreshWallet = useWalletStore((s) => s.refreshWallet);
  const [goals, setGoals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalAmount, setGoalAmount] = useState('');
  const [creating, setCreating] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchGoals = useCallback(async () => {
    setFetchError(null);
    try {
      const res = await ApiClient.get<any>('/savings');
      if (res.success && res.data) {
        const items = res.data.items || res.data || [];
        setGoals(Array.isArray(items) ? items : []);
      }
    } catch (e: any) {
      console.error('Savings fetch error:', e);
      setFetchError(e.message || 'Failed to load savings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchGoals(); }, [fetchGoals]);

  const { refreshControlProps } = useRefreshControl(fetchGoals);

  const totalSavings = goals.reduce((sum, g) => sum + (g.current_amount || 0), 0);
  const monthlyContribution = goals.reduce((sum, g) => sum + (g.monthly_contribution || 0), 0);
  const completedGoals = goals.filter(g => g.target_amount > 0 && g.current_amount >= g.target_amount).length;

  const handleAddGoal = async () => {
    if (!goalName || !goalAmount) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    setCreating(true);
    try {
      const res = await ApiClient.post<any>('/savings', {
        name: goalName,
        target_amount: parseFloat(goalAmount),
        icon: 'airplane',
      });
      if (res.success) {
        Alert.alert('Success', `Goal "${goalName}" created!`);
        setGoalName('');
        setGoalAmount('');
        setShowAddGoal(false);
        fetchGoals();
      } else {
        Alert.alert('Error', res.error || 'Failed to create goal');
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to create goal');
    } finally {
      setCreating(false);
    }
  };

  const handleDeposit = async (goalId: string, goalName: string) => {
    Alert.prompt ? Alert.prompt('Deposit', `Enter amount to deposit to "${goalName}" (KES)`, async (amount) => {
      if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) return;
      try {
        const res = await ApiClient.post<any>(`/savings/${goalId}/deposit`, null, { params: { amount: Number(amount) } });
        if (res.success) {
          Alert.alert('Success', `KES ${Number(amount).toLocaleString()} deposited to ${goalName}!`);
          fetchGoals();
          refreshWallet();
        } else {
          Alert.alert('Error', res.error || 'Deposit failed');
        }
      } catch (e: any) {
        Alert.alert('Error', e.message || 'Deposit failed');
      }
    }, 'plain-text', '', 'numeric-pad') : Alert.alert('Deposit', 'Enter an amount to deposit', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Deposit KES 500', onPress: async () => {
        const res = await ApiClient.post<any>(`/savings/${goalId}/deposit`, null, { params: { amount: 500 } });
        if (res.success) { Alert.alert('Success', 'KES 500 deposited!'); fetchGoals(); refreshWallet(); }
      }},
      { text: 'Deposit KES 1,000', onPress: async () => {
        const res = await ApiClient.post<any>(`/savings/${goalId}/deposit`, null, { params: { amount: 1000 } });
        if (res.success) { Alert.alert('Success', 'KES 1,000 deposited!'); fetchGoals(); refreshWallet(); }
      }},
    ]);
  };

  const handleWithdraw = async (goalId: string, goalName: string, currentAmount: number) => {
    Alert.prompt ? Alert.prompt('Withdraw', `Enter amount to withdraw from "${goalName}" (Balance: KES ${currentAmount.toLocaleString()})`, async (amount) => {
      if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) return;
      if (Number(amount) > currentAmount) {
        Alert.alert('Error', 'Amount exceeds available balance');
        return;
      }
      try {
        const res = await ApiClient.post<any>(`/savings/${goalId}/withdrawal`, null, { params: { amount: Number(amount) } });
        if (res.success) {
          Alert.alert('Success', `KES ${Number(amount).toLocaleString()} withdrawn from ${goalName}!`);
          fetchGoals();
          refreshWallet();
        } else {
          Alert.alert('Error', res.error || 'Withdrawal failed');
        }
      } catch (e: any) {
        Alert.alert('Error', e.message || 'Withdrawal failed');
      }
    }, 'plain-text', '', 'numeric-pad') : Alert.alert('Withdraw', `Withdraw from ${goalName}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Withdraw All', style: 'destructive', onPress: async () => {
        const res = await ApiClient.post<any>(`/savings/${goalId}/withdrawal`, null, { params: { amount: currentAmount } });
        if (res.success) { Alert.alert('Success', `KES ${currentAmount.toLocaleString()} withdrawn!`); fetchGoals(); refreshWallet(); }
      }},
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Savings</Text>
        </View>
        <View style={{ padding: 16 }}>
          <SkeletonLoader width="100%" height={120} borderRadius={16} />
          <View style={{ marginTop: 16 }}>
            <SkeletonLoader variant="list-item" count={3} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (fetchError && goals.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Savings</Text>
        </View>
        <ErrorFallback
          message={fetchError}
          onRetry={() => {
            setLoading(true);
            fetchGoals();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]}>Savings</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl {...refreshControlProps} />}
      >
        {/* Total Savings Card with Gradient */}
        <LinearGradient
          colors={['#10B981', '#34D399']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.totalSavingsCard}
        >
          <Text style={styles.savingsLabel}>Total Savings</Text>
          <AnimatedNumber
            value={totalSavings}
            type="currency"
            prefix="KES"
            style={styles.savingsAmount}
          />
          {monthlyContribution > 0 && (
            <Text style={styles.monthlyLabel}>+KES {monthlyContribution.toLocaleString()}/month</Text>
          )}
        </LinearGradient>

        {/* Summary Row */}
        <View style={styles.summaryRow}>
          <View style={[styles.summaryCard, { backgroundColor: theme.surface }]}>
            <View style={[styles.summaryIconCircle, { backgroundColor: theme.primary + '15' }]}>
              <MaterialCommunityIcons name="target" size={20} color={theme.primary} />
            </View>
            <Text style={[styles.summaryValue, { color: theme.text }]}>{goals.length}</Text>
            <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Total Goals</Text>
          </View>
          <View style={[styles.summaryCard, { backgroundColor: theme.surface }]}>
            <View style={[styles.summaryIconCircle, { backgroundColor: theme.success + '15' }]}>
              <MaterialCommunityIcons name="check-circle" size={20} color={theme.success} />
            </View>
            <Text style={[styles.summaryValue, { color: theme.text }]}>{completedGoals}</Text>
            <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Completed</Text>
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: theme.surface }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Active Goals</Text>
            <Text style={[styles.goalCount, { color: theme.textSecondary }]}>{goals.length}</Text>
          </View>

          {goals.length === 0 ? (
            <EmptyState
              variant="no-savings"
              compact
              action={{
                label: 'Create Your First Goal',
                icon: 'plus',
                onPress: () => setShowAddGoal(true),
              }}
            />
          ) : goals.map((goal) => {
            const progress = goal.target_amount > 0 ? (goal.current_amount / goal.target_amount) * 100 : 0;
            const progressColor = getProgressColor(progress);
            const motivationalText = getMotivationalText(progress);
            return (
              <TouchableOpacity
                key={goal.id}
                style={[styles.goalCard, { backgroundColor: theme.card, borderColor: theme.border }]}
                activeOpacity={0.9}
              >
                <View style={styles.goalHeader}>
                  <View style={[styles.goalIconContainer, { backgroundColor: theme.primary + '15' }]}>
                    <MaterialCommunityIcons name={(goal.icon || 'airplane') as any} size={24} color={theme.primary} />
                  </View>
                  <View style={styles.goalInfo}>
                    <Text style={[styles.goalName, { color: theme.text }]}>{goal.name}</Text>
                    <Text style={[styles.goalDeadline, { color: theme.textSecondary }]}>
                      {goal.target_date ? `Due ${new Date(goal.target_date).toLocaleDateString()}` : 'No deadline'}
                    </Text>
                  </View>
                  {/* Circular Progress Indicator */}
                  <View style={styles.circularProgressContainer}>
                    <View style={[styles.circularProgressBg, { borderColor: theme.border }]}>
                      <View style={[styles.circularProgressFill, {
                        borderColor: progressColor,
                        borderTopColor: progress >= 25 ? progressColor : 'transparent',
                        borderRightColor: progress >= 50 ? progressColor : 'transparent',
                        borderBottomColor: progress >= 75 ? progressColor : 'transparent',
                        borderLeftColor: progress >= 100 ? progressColor : 'transparent',
                      }]} />
                      <Text style={[styles.circularProgressText, { color: progressColor }]}>
                        {Math.round(Math.min(progress, 100))}%
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={[styles.goalAmountText, { color: theme.textSecondary }]}>
                  KES {(goal.current_amount || 0).toLocaleString()} / {(goal.target_amount || 0).toLocaleString()}
                </Text>

                <View style={[styles.goalProgressTrack, { backgroundColor: theme.border }]}>
                  <View style={[styles.goalProgressFill, { width: `${Math.min(progress, 100)}%`, backgroundColor: progressColor }]} />
                </View>

                <Text style={[styles.motivationalText, { color: progressColor }]}>{motivationalText}</Text>

                {/* Action Buttons */}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                  <TouchableOpacity
                    style={{ flex: 1, backgroundColor: COLORS.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}
                    onPress={() => handleDeposit(goal.id, goal.name)}
                  >
                    <MaterialCommunityIcons name="plus-circle" size={16} color={COLORS.white} />
                    <Text style={{ color: COLORS.white, fontSize: 13, fontWeight: '600' }}>Deposit</Text>
                  </TouchableOpacity>
                  {(goal.current_amount || 0) > 0 && (
                    <TouchableOpacity
                      style={{ flex: 1, backgroundColor: theme.surface, borderRadius: 10, paddingVertical: 10, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: theme.border }}
                      onPress={() => handleWithdraw(goal.id, goal.name, goal.current_amount || 0)}
                    >
                      <MaterialCommunityIcons name="arrow-down-circle" size={16} color={theme.text} />
                      <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>Withdraw</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <TouchableOpacity style={[styles.fab, { backgroundColor: theme.primary }]} onPress={() => setShowAddGoal(true)}>
        <MaterialCommunityIcons name="plus" size={28} color="#FFFFFF" />
      </TouchableOpacity>

      <Modal visible={showAddGoal} animationType="slide" transparent onRequestClose={() => setShowAddGoal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowAddGoal(false)}>
                <MaterialCommunityIcons name="close" size={24} color={theme.textSecondary} />
              </TouchableOpacity>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Create Savings Goal</Text>
              <View style={{ width: 24 }} />
            </View>

            <View style={styles.modalForm}>
              <Text style={[styles.inputLabel, { color: theme.text }]}>Goal Name</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background }]}
                placeholder="e.g., Maasai Mara Trip"
                placeholderTextColor={theme.textSecondary}
                value={goalName}
                onChangeText={setGoalName}
              />

              <Text style={[styles.inputLabel, { color: theme.text }]}>Target Amount (KES)</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background }]}
                placeholder="100000"
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                value={goalAmount}
                onChangeText={setGoalAmount}
              />

              <TouchableOpacity style={[styles.submitButton, { backgroundColor: theme.primary }]} onPress={handleAddGoal} disabled={creating}>
                {creating ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitButtonText}>Create Goal</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1 },
  title: { fontSize: 28, fontWeight: '700' },
  totalSavingsCard: {
    marginHorizontal: 16,
    marginVertical: 16,
    borderRadius: 16,
    padding: 24,
    ...SHADOWS.medium,
  },
  savingsLabel: { fontSize: 13, color: '#FFFFFFB0', fontWeight: '500', marginBottom: 8 },
  savingsAmount: { fontSize: 32, fontWeight: '700', color: '#FFFFFF', marginBottom: 8 },
  monthlyLabel: { fontSize: 12, color: '#FFFFFFD0', fontWeight: '600' },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  summaryCard: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    gap: 4,
  },
  summaryIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  summaryValue: { fontSize: 20, fontWeight: '700' },
  summaryLabel: { fontSize: 12, fontWeight: '500' },
  section: { marginVertical: 8, paddingVertical: 16, borderRadius: 12 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  goalCount: { fontSize: 13, fontWeight: '600' },
  goalCard: {
    marginHorizontal: 16,
    marginVertical: 8,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  goalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 12 },
  goalIconContainer: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  goalInfo: { flex: 1 },
  goalName: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  goalDeadline: { fontSize: 12 },
  goalAmountText: { fontSize: 12, fontWeight: '600', marginBottom: 8 },
  goalProgressTrack: { height: 8, borderRadius: 4, marginBottom: 6 },
  goalProgressFill: { height: 8, borderRadius: 4 },
  motivationalText: { fontSize: 12, fontWeight: '600' },
  circularProgressContainer: { alignItems: 'center' },
  circularProgressBg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  circularProgressFill: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
  },
  circularProgressText: { fontSize: 11, fontWeight: '700' },
  fab: { position: 'absolute', bottom: 24, right: 24, width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center', ...SHADOWS.large },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 12, paddingBottom: 40 },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 24 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalForm: { paddingHorizontal: 20 },
  inputLabel: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, fontSize: 15, marginBottom: 20 },
  submitButton: { borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  submitButtonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});
