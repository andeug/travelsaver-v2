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
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../../constants/colors';
import { ApiClient } from '../../services/api';
import { useTheme } from '../../contexts/ThemeContext';
import { useWalletStore } from '../../stores/walletStore';
import { useRefreshControl } from '../../hooks/useRefreshControl';
import { ErrorFallback } from '../../components/ErrorFallback';
import { SkeletonLoader } from '../../components/SkeletonLoader';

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
      if (!amount || isNaN(Number(amount))) return;
      const res = await ApiClient.post<any>(`/savings/${goalId}/deposit`, { amount: Number(amount) });
      if (res.success) {
        Alert.alert('Success', `KES ${Number(amount).toLocaleString()} deposited!`);
        fetchGoals();
        refreshWallet();
      } else {
        Alert.alert('Error', res.error || 'Deposit failed');
      }
    }) : Alert.alert('Deposit', 'Use the Top Up feature to add funds to your savings goals');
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
        <View style={[styles.totalSavingsCard, { backgroundColor: theme.card }]}>
          <View style={[styles.savingsContent]}>
            <Text style={styles.savingsLabel}>Total Savings</Text>
            <Text style={styles.savingsAmount}>KES {totalSavings.toLocaleString()}</Text>
            {monthlyContribution > 0 && (
              <Text style={styles.monthlyLabel}>+KES {monthlyContribution.toLocaleString()}/month</Text>
            )}
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: theme.card }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Active Goals</Text>
            <Text style={styles.goalCount}>{goals.length}</Text>
          </View>

          {goals.length === 0 ? (
            <View style={{ padding: 32, alignItems: 'center' }}>
              <MaterialCommunityIcons name="piggy-bank" size={48} color={COLORS.gray400} />
              <Text style={{ marginTop: 12, color: COLORS.gray500, fontSize: 14 }}>No savings goals yet. Create one!</Text>
            </View>
          ) : goals.map((goal) => {
            const progress = goal.target_amount > 0 ? (goal.current_amount / goal.target_amount) * 100 : 0;
            return (
              <TouchableOpacity key={goal.id} style={styles.goalCard} onPress={() => handleDeposit(goal.id, goal.name)}>
                <View style={styles.goalHeader}>
                  <View style={styles.goalIconContainer}>
                    <MaterialCommunityIcons name={(goal.icon || 'airplane') as any} size={24} color={COLORS.primary} />
                  </View>
                  <View style={styles.goalInfo}>
                    <Text style={styles.goalName}>{goal.name}</Text>
                    <Text style={styles.goalDeadline}>
                      {goal.target_date ? `Due ${new Date(goal.target_date).toLocaleDateString()}` : 'No deadline'}
                    </Text>
                  </View>
                  <Text style={styles.goalAmountText}>
                    KES {(goal.current_amount || 0).toLocaleString()} / {(goal.target_amount || 0).toLocaleString()}
                  </Text>
                </View>
                <View style={styles.goalProgressTrack}>
                  <View style={[styles.goalProgressFill, { width: `${Math.min(progress, 100)}%` }]} />
                </View>
                <Text style={styles.goalPercent}>{Math.round(progress)}%</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={() => setShowAddGoal(true)}>
        <MaterialCommunityIcons name="plus" size={28} color={COLORS.white} />
      </TouchableOpacity>

      <Modal visible={showAddGoal} animationType="slide" transparent onRequestClose={() => setShowAddGoal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowAddGoal(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.gray700} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Create Savings Goal</Text>
              <View style={{ width: 24 }} />
            </View>

            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Goal Name</Text>
              <TextInput style={styles.input} placeholder="e.g., Maasai Mara Trip" placeholderTextColor={COLORS.gray400} value={goalName} onChangeText={setGoalName} />

              <Text style={styles.inputLabel}>Target Amount (KES)</Text>
              <TextInput style={styles.input} placeholder="100000" placeholderTextColor={COLORS.gray400} keyboardType="decimal-pad" value={goalAmount} onChangeText={setGoalAmount} />

              <TouchableOpacity style={styles.submitButton} onPress={handleAddGoal} disabled={creating}>
                {creating ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.submitButtonText}>Create Goal</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: { paddingHorizontal: 16, paddingVertical: 16, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.gray100 },
  title: { fontSize: 28, fontWeight: '700', color: COLORS.gray900 },
  totalSavingsCard: { marginHorizontal: 16, marginVertical: 16, backgroundColor: COLORS.white, borderRadius: 16, overflow: 'hidden', ...SHADOWS.medium },
  savingsContent: { padding: 20, backgroundColor: `${COLORS.primary}10` },
  savingsLabel: { fontSize: 13, color: COLORS.gray600, fontWeight: '500', marginBottom: 8 },
  savingsAmount: { fontSize: 32, fontWeight: '700', color: COLORS.primary, marginBottom: 8 },
  monthlyLabel: { fontSize: 12, color: COLORS.success, fontWeight: '600' },
  section: { backgroundColor: COLORS.white, marginVertical: 8, paddingVertical: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },
  goalCount: { fontSize: 13, color: COLORS.gray500, fontWeight: '600' },
  goalCard: { backgroundColor: COLORS.white, marginHorizontal: 16, marginVertical: 8, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: COLORS.gray100 },
  goalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, gap: 12 },
  goalIconContainer: { width: 48, height: 48, borderRadius: 24, backgroundColor: `${COLORS.primary}10`, justifyContent: 'center', alignItems: 'center' },
  goalInfo: { flex: 1 },
  goalName: { fontSize: 14, fontWeight: '700', color: COLORS.gray900, marginBottom: 2 },
  goalDeadline: { fontSize: 12, color: COLORS.gray500 },
  goalAmountText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  goalProgressTrack: { height: 8, backgroundColor: COLORS.gray100, borderRadius: 4, marginBottom: 4 },
  goalProgressFill: { height: 8, backgroundColor: COLORS.primary, borderRadius: 4 },
  goalPercent: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  fab: { position: 'absolute', bottom: 24, right: 24, width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', ...SHADOWS.large },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: COLORS.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 20, paddingBottom: 40 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },
  modalForm: { paddingHorizontal: 20 },
  inputLabel: { fontSize: 14, fontWeight: '600', color: COLORS.gray700, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: COLORS.gray200, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.gray900, marginBottom: 16, backgroundColor: COLORS.gray50 },
  submitButton: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  submitButtonText: { fontSize: 16, fontWeight: '700', color: COLORS.white },
});
