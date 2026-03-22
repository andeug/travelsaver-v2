import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';
import {
  InsuranceService,
  InsuranceQuote,
  InsurancePolicy,
  InsuranceClaim,
} from '../services/insurance';
import { useTheme } from '../contexts/ThemeContext';
import { ErrorFallback } from '../components/ErrorFallback';
import { SkeletonLoader } from '../components/SkeletonLoader';

type TabKey = 'plans' | 'policies' | 'claims';

const PLAN_ICONS: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  basic: 'shield-outline',
  standard: 'shield-check',
  premium: 'shield-star',
};

const PLAN_COLORS: Record<string, string> = {
  basic: COLORS.info,
  standard: COLORS.primary,
  premium: COLORS.accent,
};

const PLAN_BENEFITS: Record<string, string[]> = {
  basic: [
    'Emergency medical coverage',
    'Medical evacuation',
    '24/7 helpline',
  ],
  standard: [
    'Emergency medical coverage',
    'Medical evacuation',
    'Trip cancellation',
    'Baggage loss up to KES 50,000',
    '24/7 helpline',
  ],
  premium: [
    'Emergency medical coverage',
    'Medical evacuation',
    'Trip cancellation',
    'Baggage loss up to KES 150,000',
    'Flight delay compensation',
    'Adventure sports cover',
    'Rental car damage',
    '24/7 concierge',
  ],
};

export default function InsuranceScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>('plans');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Plans
  const [plans, setPlans] = useState<InsuranceQuote[]>([]);
  const [comparePlans, setComparePlans] = useState(false);

  // Policies
  const [policies, setPolicies] = useState<InsurancePolicy[]>([]);

  // Claims
  const [claims, setClaims] = useState<InsuranceClaim[]>([]);
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [claimPolicyId, setClaimPolicyId] = useState('');
  const [claimDescription, setClaimDescription] = useState('');
  const [claimAmount, setClaimAmount] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      if (activeTab === 'plans') {
        // Use a placeholder destination for browsing plans
        const quotes = await InsuranceService.getPlans(
          '00000000-0000-0000-0000-000000000001',
          7,
          1
        ).catch(() => []);
        setPlans(quotes);
      } else if (activeTab === 'policies') {
        const pols = await InsuranceService.getPolicies().catch(() => []);
        setPolicies(pols);
      } else {
        const cls = await InsuranceService.getClaims().catch(() => []);
        setClaims(cls);
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed to load data';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const [purchasing, setPurchasing] = useState(false);

  const handlePurchase = (tier: string) => {
    const quote = plans.find((q: InsuranceQuote) => q.tier === tier);
    const premium = quote?.premium || 0;
    Alert.alert(
      'Purchase Insurance',
      `Purchase the ${tier.charAt(0).toUpperCase() + tier.slice(1)} plan for KES ${premium.toLocaleString()}?\n\nThis will be deducted from your wallet.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Pay KES ${premium.toLocaleString()}`,
          onPress: async () => {
            setPurchasing(true);
            try {
              const result = await InsuranceService.purchase({
                booking_id: '00000000-0000-0000-0000-000000000000',
                destination_id: '00000000-0000-0000-0000-000000000001',
                duration_days: 7,
                travelers: 1,
                tier,
              });
              Alert.alert(
                'Insurance Purchased!',
                `Your ${tier} policy is now active.\nPolicy ID: ${result.policy_id}`,
                [{ text: 'View Policies', onPress: () => setActiveTab('policies') }]
              );
              setActiveTab('policies'); fetchData();
            } catch (e: any) {
              Alert.alert('Purchase Failed', e.message || 'Could not complete purchase. Check your wallet balance.');
            } finally {
              setPurchasing(false);
            }
          },
        },
      ]
    );
  };

  const handleSubmitClaim = async () => {
    if (!claimPolicyId || !claimDescription || !claimAmount) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    const amount = parseFloat(claimAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }
    setSubmittingClaim(true);
    try {
      await InsuranceService.submitClaim({
        policy_id: claimPolicyId,
        description: claimDescription,
        amount,
      });
      Alert.alert('Success', 'Your claim has been submitted for review.');
      setClaimPolicyId('');
      setClaimDescription('');
      setClaimAmount('');
      setShowClaimForm(false);
      fetchData();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed to submit claim';
      Alert.alert('Error', message);
    } finally {
      setSubmittingClaim(false);
    }
  };

  const renderTabs = () => (
    <View style={[styles.tabs, { backgroundColor: theme.card }]}>
      {(['plans', 'policies', 'claims'] as TabKey[]).map((tab) => (
        <TouchableOpacity
          key={tab}
          style={[styles.tab, { backgroundColor: theme.surface }, activeTab === tab && styles.tabActive]}
          onPress={() => setActiveTab(tab)}
        >
          <Text style={[styles.tabText, { color: theme.textSecondary }, activeTab === tab && styles.tabTextActive]}>
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderPlanCard = (plan: InsuranceQuote) => {
    const color = PLAN_COLORS[plan.tier] || COLORS.primary;
    const icon = PLAN_ICONS[plan.tier] || 'shield-outline';
    const benefits = PLAN_BENEFITS[plan.tier] || [];

    return (
      <View key={plan.tier} style={[styles.planCard, { backgroundColor: theme.card, borderTopColor: color, borderTopWidth: 3 }]}>
        <View style={styles.planHeader}>
          <View style={[styles.planIconContainer, { backgroundColor: `${color}15` }]}>
            <MaterialCommunityIcons name={icon} size={28} color={color} />
          </View>
          <View style={styles.planHeaderText}>
            <Text style={[styles.planTier, { color: theme.text }]}>{(plan.tier ?? 'unknown').charAt(0).toUpperCase() + (plan.tier ?? 'unknown').slice(1)}</Text>
            <Text style={[styles.planCoverage, { color: theme.textSecondary }]}>{plan.coverage}</Text>
          </View>
        </View>

        <View style={styles.planPriceRow}>
          <Text style={[styles.planPrice, { color }]}>
            {plan.currency} {plan.premium.toLocaleString()}
          </Text>
          <Text style={[styles.planPriceSub, { color: theme.textSecondary }]}>
            / {plan.duration_days} days, {plan.travelers} traveler{plan.travelers > 1 ? 's' : ''}
          </Text>
        </View>

        <View style={styles.benefitsList}>
          {benefits.map((benefit, idx) => (
            <View key={idx} style={styles.benefitRow}>
              <MaterialCommunityIcons name="check-circle" size={16} color={COLORS.success} />
              <Text style={[styles.benefitText, { color: theme.textSecondary }]}>{benefit}</Text>
            </View>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.purchaseButton, { backgroundColor: color }]}
          onPress={() => handlePurchase(plan.tier)}
        >
          <Text style={styles.purchaseButtonText}>Get {(plan.tier ?? 'unknown').charAt(0).toUpperCase() + (plan.tier ?? 'unknown').slice(1)}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderCompareTable = () => {
    if (plans.length === 0) return null;
    const allBenefits = Array.from(
      new Set(Object.values(PLAN_BENEFITS).flat())
    );

    return (
      <View style={styles.compareContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {/* Header row */}
            <View style={[styles.compareRow, { borderBottomColor: theme.border }]}>
              <View style={[styles.compareCell, styles.compareLabelCell]}>
                <Text style={[styles.compareHeaderText, { color: theme.text }]}>Feature</Text>
              </View>
              {plans.map((plan) => (
                <View key={plan.tier} style={styles.compareCell}>
                  <Text style={[styles.compareHeaderText, { color: PLAN_COLORS[plan.tier] }]}>
                    {(plan.tier ?? 'unknown').charAt(0).toUpperCase() + (plan.tier ?? 'unknown').slice(1)}
                  </Text>
                </View>
              ))}
            </View>

            {/* Price row */}
            <View style={[styles.compareRow, { borderBottomColor: theme.border }]}>
              <View style={[styles.compareCell, styles.compareLabelCell]}>
                <Text style={[styles.compareLabelText, { color: theme.textSecondary }]}>Price</Text>
              </View>
              {plans.map((plan) => (
                <View key={plan.tier} style={styles.compareCell}>
                  <Text style={[styles.compareValueText, { color: theme.text }]}>KES {plan.premium.toLocaleString()}</Text>
                </View>
              ))}
            </View>

            {/* Benefit rows */}
            {allBenefits.map((benefit, idx) => (
              <View key={idx} style={[styles.compareRow, { borderBottomColor: theme.border }, idx % 2 === 0 ? { backgroundColor: theme.background } : undefined]}>
                <View style={[styles.compareCell, styles.compareLabelCell]}>
                  <Text style={[styles.compareLabelText, { color: theme.textSecondary }]}>{benefit}</Text>
                </View>
                {plans.map((plan) => {
                  const has = (PLAN_BENEFITS[plan.tier] || []).includes(benefit);
                  return (
                    <View key={plan.tier} style={styles.compareCell}>
                      <MaterialCommunityIcons
                        name={has ? 'check-circle' : 'close-circle-outline'}
                        size={18}
                        color={has ? COLORS.success : theme.border}
                      />
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    );
  };

  const renderPolicyCard = (policy: InsurancePolicy) => {
    const isActive = policy.status === 'active';
    return (
      <View key={policy.id} style={[styles.policyCard, { backgroundColor: theme.card }]}>
        <View style={styles.policyHeader}>
          <View style={[styles.policyBadge, { backgroundColor: isActive ? `${COLORS.success}15` : `${theme.textSecondary}15` }]}>
            <Text style={[styles.policyBadgeText, { color: isActive ? COLORS.success : theme.textSecondary }]}>
              {(policy.status ?? '').toUpperCase()}
            </Text>
          </View>
          <Text style={[styles.policyTier, { color: theme.text }]}>
            {(policy.tier ?? 'unknown').charAt(0).toUpperCase() + (policy.tier ?? 'unknown').slice(1)}
          </Text>
        </View>
        <View style={styles.policyDetails}>
          <View style={styles.policyDetailRow}>
            <Text style={[styles.policyLabel, { color: theme.textSecondary }]}>Premium</Text>
            <Text style={[styles.policyValue, { color: theme.text }]}>KES {policy.premium.toLocaleString()}</Text>
          </View>
          {policy.coverage_start && (
            <View style={styles.policyDetailRow}>
              <Text style={[styles.policyLabel, { color: theme.textSecondary }]}>Coverage</Text>
              <Text style={[styles.policyValue, { color: theme.text }]}>
                {new Date(policy.coverage_start).toLocaleDateString()} -{' '}
                {policy.coverage_end ? new Date(policy.coverage_end).toLocaleDateString() : 'Ongoing'}
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderClaimCard = (claim: InsuranceClaim) => (
    <View key={claim.id} style={[styles.claimCard, { backgroundColor: theme.card }]}>
      <View style={styles.claimHeader}>
        <View style={[styles.policyBadge, {
          backgroundColor: claim.status === 'approved' ? `${COLORS.success}15` :
            claim.status === 'rejected' ? `${COLORS.error}15` : `${COLORS.warning}15`,
        }]}>
          <Text style={[styles.policyBadgeText, {
            color: claim.status === 'approved' ? COLORS.success :
              claim.status === 'rejected' ? COLORS.error : COLORS.warning,
          }]}>
            {(claim.status ?? '').toUpperCase()}
          </Text>
        </View>
        <Text style={[styles.claimAmount, { color: theme.text }]}>KES {claim.amount.toLocaleString()}</Text>
      </View>
      <Text style={[styles.claimDescription, { color: theme.textSecondary }]}>{claim.description}</Text>
      <Text style={[styles.claimDate, { color: theme.textSecondary }]}>{new Date(claim.created_at).toLocaleDateString()}</Text>
    </View>
  );

  const renderContent = () => {
    if (loading) {
      return (
        <View style={{ padding: 16 }}>
          <SkeletonLoader variant="card" count={3} />
        </View>
      );
    }

    if (error) {
      return (
        <ErrorFallback
          message={error}
          onRetry={() => {
            setLoading(true);
            fetchData();
          }}
        />
      );
    }

    if (activeTab === 'plans') {
      return (
        <View>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Insurance Plans</Text>
            <TouchableOpacity onPress={() => setComparePlans(!comparePlans)}>
              <Text style={styles.compareToggle}>
                {comparePlans ? 'Card View' : 'Compare'}
              </Text>
            </TouchableOpacity>
          </View>

          {plans.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="shield-off-outline" size={48} color={theme.textSecondary} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No plans available</Text>
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>Check back later for insurance plans</Text>
            </View>
          ) : comparePlans ? (
            renderCompareTable()
          ) : (
            plans.map(renderPlanCard)
          )}
        </View>
      );
    }

    if (activeTab === 'policies') {
      return (
        <View>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>My Policies</Text>
          {policies.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="shield-outline" size={48} color={theme.textSecondary} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No policies yet</Text>
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>Purchase an insurance plan to get started</Text>
            </View>
          ) : (
            policies.map(renderPolicyCard)
          )}
        </View>
      );
    }

    // Claims tab
    return (
      <View>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Insurance Claims</Text>
          <TouchableOpacity onPress={() => setShowClaimForm(!showClaimForm)}>
            <MaterialCommunityIcons
              name={showClaimForm ? 'close' : 'plus-circle'}
              size={24}
              color={COLORS.primary}
            />
          </TouchableOpacity>
        </View>

        {showClaimForm && (
          <View style={[styles.claimForm, { backgroundColor: theme.card }]}>
            <Text style={[styles.formTitle, { color: theme.text }]}>Submit a Claim</Text>
            <TextInput
              style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background }]}
              placeholder="Policy ID"
              placeholderTextColor={theme.textSecondary}
              value={claimPolicyId}
              onChangeText={setClaimPolicyId}
            />
            <TextInput
              style={[styles.input, styles.textArea, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background }]}
              placeholder="Describe what happened..."
              placeholderTextColor={theme.textSecondary}
              value={claimDescription}
              onChangeText={setClaimDescription}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
            <TextInput
              style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background }]}
              placeholder="Claim amount (KES)"
              placeholderTextColor={theme.textSecondary}
              value={claimAmount}
              onChangeText={setClaimAmount}
              keyboardType="numeric"
            />
            <TouchableOpacity
              style={styles.submitButton}
              onPress={handleSubmitClaim}
              disabled={submittingClaim}
            >
              {submittingClaim ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.submitButtonText}>Submit Claim</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {claims.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="file-document-outline" size={48} color={theme.textSecondary} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>No claims</Text>
            <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>You have not submitted any claims</Text>
          </View>
        ) : (
          claims.map(renderClaimCard)
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Travel Insurance</Text>
        <View style={{ width: 40 }} />
      </View>

      {renderTabs()}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {renderContent()}
        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
  content: { padding: 16 },

  // Tabs
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: COLORS.white },

  // Section
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  compareToggle: { fontSize: 14, fontWeight: '600', color: COLORS.primary },

  // Plan Card
  planCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    ...SHADOWS.small,
  },
  planHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  planIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  planHeaderText: { flex: 1 },
  planTier: { fontSize: 18, fontWeight: '700' },
  planCoverage: { fontSize: 13, marginTop: 2 },
  planPriceRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 12 },
  planPrice: { fontSize: 24, fontWeight: '700' },
  planPriceSub: { fontSize: 13, marginLeft: 4 },
  benefitsList: { marginBottom: 16 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  benefitText: { fontSize: 13, flex: 1 },
  purchaseButton: {
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  purchaseButtonText: { fontSize: 15, fontWeight: '700', color: COLORS.white },

  // Compare
  compareContainer: { marginBottom: 16 },
  compareRow: { flexDirection: 'row', borderBottomWidth: 1 },
  compareCell: {
    width: 100,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareLabelCell: { width: 140, alignItems: 'flex-start' },
  compareHeaderText: { fontSize: 13, fontWeight: '700' },
  compareLabelText: { fontSize: 12 },
  compareValueText: { fontSize: 12, fontWeight: '600' },

  // Policy Card
  policyCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    ...SHADOWS.small,
  },
  policyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  policyBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  policyBadgeText: { fontSize: 11, fontWeight: '700' },
  policyTier: { fontSize: 16, fontWeight: '700' },
  policyDetails: {},
  policyDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  policyLabel: { fontSize: 13 },
  policyValue: { fontSize: 13, fontWeight: '600' },

  // Claim Card
  claimCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    ...SHADOWS.small,
  },
  claimHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  claimAmount: { fontSize: 16, fontWeight: '700' },
  claimDescription: { fontSize: 13, marginBottom: 6 },
  claimDate: { fontSize: 12 },

  // Claim Form
  claimForm: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    ...SHADOWS.small,
  },
  formTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 12,
  },
  textArea: { minHeight: 100, textAlignVertical: 'top' },
  submitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitButtonText: { fontSize: 14, fontWeight: '700', color: COLORS.white },

  // Error / Empty
  errorContainer: { alignItems: 'center', paddingVertical: 60 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: 16, fontWeight: '600', marginTop: 16 },
  emptySubtitle: { fontSize: 13, marginTop: 4, textAlign: 'center' },
});
