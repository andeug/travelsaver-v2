import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import {
  RewardsService,
  Tier,
  Reward,
  UserReward,
  PointsBalance,
  Badge,
  LeaderboardEntry,
  GamificationStats,
} from '../../services/rewards';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

// ── Tier Colors / Icons ───────────────────────────────────────────────────

const TIER_ICONS: Record<string, string> = {
  bronze: 'shield-outline',
  silver: 'shield-half-full',
  gold: 'shield-star',
  platinum: 'shield-crown',
};

const TIER_COLORS: Record<string, string> = {
  bronze: '#CD7F32',
  silver: '#C0C0C0',
  gold: '#FFD700',
  platinum: '#E5E4E2',
};

// ── Badge Icon Map ────────────────────────────────────────────────────────

const BADGE_ICONS: Record<string, { icon: string; color: string }> = {
  first_trip: { icon: 'airplane-takeoff', color: COLORS.primary },
  big_saver: { icon: 'piggy-bank', color: COLORS.success },
  explorer: { icon: 'compass', color: COLORS.info },
  social_butterfly: { icon: 'account-group', color: COLORS.secondary },
  default: { icon: 'medal', color: COLORS.accentDark },
};

function getBadgeVisual(badgeType: string) {
  return BADGE_ICONS[badgeType] || BADGE_ICONS.default;
}

// ── Reward Type Icons ─────────────────────────────────────────────────────

const REWARD_ICONS: Record<string, string> = {
  discount: 'tag',
  freebie: 'gift',
  upgrade: 'arrow-up-bold',
  cashback: 'cash-refund',
  experience: 'compass-rose',
};

// ── Loading Skeleton ──────────────────────────────────────────────────────

function SkeletonBlock({ width, height, style }: { width: number | string; height: number; style?: any }) {
  return (
    <View
      style={[
        { width: width as any, height, backgroundColor: COLORS.gray200, borderRadius: 8 },
        style,
      ]}
    />
  );
}

function LoadingSkeleton() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      <SkeletonBlock width="100%" height={140} style={{ borderRadius: 16, marginBottom: 20 }} />
      <SkeletonBlock width="100%" height={90} style={{ borderRadius: 16, marginBottom: 20 }} />
      <SkeletonBlock width="40%" height={22} style={{ marginBottom: 12 }} />
      <View style={{ flexDirection: 'row', gap: 12, marginBottom: 24 }}>
        <SkeletonBlock width="48%" height={140} style={{ borderRadius: 12 }} />
        <SkeletonBlock width="48%" height={140} style={{ borderRadius: 12 }} />
      </View>
      <SkeletonBlock width="40%" height={22} style={{ marginBottom: 12 }} />
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 24 }}>
        <SkeletonBlock width={70} height={70} style={{ borderRadius: 35 }} />
        <SkeletonBlock width={70} height={70} style={{ borderRadius: 35 }} />
        <SkeletonBlock width={70} height={70} style={{ borderRadius: 35 }} />
      </View>
    </ScrollView>
  );
}

// ── Error State ───────────────────────────────────────────────────────────

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.errorContainer, { backgroundColor: theme.background }]}>
      <MaterialCommunityIcons name="alert-circle-outline" size={56} color={COLORS.gray400} />
      <Text style={styles.errorTitle}>Could not load rewards</Text>
      <Text style={styles.errorMessage}>{message}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
        <MaterialCommunityIcons name="refresh" size={18} color={COLORS.white} />
        <Text style={styles.retryText}>Try Again</Text>
      </TouchableOpacity>
    </View>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────

export default function RewardsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [balance, setBalance] = useState<PointsBalance | null>(null);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [myRewards, setMyRewards] = useState<UserReward[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [stats, setStats] = useState<GamificationStats | null>(null);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const [balanceData, tiersData, rewardsData, myRewardsData, badgesData, leaderboardData, statsData] =
        await Promise.all([
          RewardsService.getPointsBalance().catch(() => null),
          RewardsService.getTiers().catch(() => []),
          RewardsService.listRewards(0, 20).catch(() => ({ items: [] })),
          RewardsService.getMyRewards(0, 20).catch(() => ({ items: [] })),
          RewardsService.getBadges().catch(() => []),
          RewardsService.getLeaderboard(5).catch(() => []),
          RewardsService.getMyStats().catch(() => null),
        ]);

      setBalance(balanceData);
      setTiers(Array.isArray(tiersData) ? tiersData : []);
      setRewards(rewardsData.items || []);
      setMyRewards(myRewardsData.items || []);
      setBadges(Array.isArray(badgesData) ? badgesData : []);
      setLeaderboard(Array.isArray(leaderboardData) ? leaderboardData : []);
      setStats(statsData);
    } catch (err: any) {
      setError(err.message || 'Failed to load rewards data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  }, [fetchData]);

  const handleRedeem = async (reward: Reward) => {
    if (!balance || balance.points_balance < reward.points_cost) {
      Alert.alert('Insufficient Points', `You need ${reward.points_cost} points to redeem this reward. You currently have ${balance?.points_balance || 0} points.`);
      return;
    }

    Alert.alert(
      'Redeem Reward',
      `Redeem "${reward.name}" for ${reward.points_cost.toLocaleString()} points?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Redeem',
          onPress: async () => {
            setRedeemingId(reward.id);
            try {
              await RewardsService.redeemReward(reward.id);
              Alert.alert('Redeemed!', `You have successfully redeemed "${reward.name}".`);
              await fetchData();
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to redeem reward');
            } finally {
              setRedeemingId(null);
            }
          },
        },
      ]
    );
  };

  // ── Computed ────────────────────────────────────────────────────────

  const currentTierName = balance?.tier || user?.tier || 'bronze';
  const sortedTiers = [...tiers].sort((a, b) => a.level - b.level);
  const currentTier = sortedTiers.find((t) => t.name.toLowerCase() === currentTierName.toLowerCase());
  const currentTierIndex = sortedTiers.findIndex((t) => t.name.toLowerCase() === currentTierName.toLowerCase());
  const nextTier = currentTierIndex >= 0 && currentTierIndex < sortedTiers.length - 1
    ? sortedTiers[currentTierIndex + 1]
    : null;
  const totalSavings = balance?.total_savings || user?.totalSavings || 0;
  const progressToNext = nextTier
    ? Math.min(1, totalSavings / nextTier.min_savings)
    : 1;

  // ── Render ─────────────────────────────────────────────────────────

  if (loading) return <LoadingSkeleton />;
  if (error && !balance && rewards.length === 0) {
    return <ErrorState message={error} onRetry={fetchData} />;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.primary} />
      }
    >
      {/* Points Balance Card */}
      <View style={[styles.pointsCard, { backgroundColor: theme.card }]}>
        <View style={styles.pointsCardTop}>
          <MaterialCommunityIcons name="crown" size={28} color={COLORS.accent} />
          <Text style={styles.pointsLabel}>Your Points</Text>
          <Text style={styles.pointsValue}>
            {(balance?.points_balance ?? user?.points ?? 0).toLocaleString()}
          </Text>
        </View>

        {/* Tier Progress */}
        <View style={[styles.tierSection, { backgroundColor: theme.card }]}>
          <View style={styles.tierRow}>
            <View style={styles.tierBadge}>
              <MaterialCommunityIcons
                name={(TIER_ICONS[currentTierName.toLowerCase()] || 'shield-outline') as any}
                size={20}
                color={TIER_COLORS[currentTierName.toLowerCase()] || COLORS.primary}
              />
              <Text style={[styles.tierName, { color: TIER_COLORS[currentTierName.toLowerCase()] || COLORS.primary }]}>
                {currentTierName.charAt(0).toUpperCase() + currentTierName.slice(1)}
              </Text>
            </View>
            {nextTier && (
              <Text style={styles.nextTierText}>
                Next: {nextTier.name.charAt(0).toUpperCase() + nextTier.name.slice(1)}
              </Text>
            )}
          </View>
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, { width: `${progressToNext * 100}%` }]} />
          </View>
          {nextTier && (
            <Text style={styles.progressText}>
              {totalSavings.toLocaleString()} / {nextTier.min_savings.toLocaleString()} savings to next tier
            </Text>
          )}
          {!nextTier && (
            <Text style={styles.progressText}>You have reached the highest tier!</Text>
          )}
        </View>

        {/* Tier Benefits */}
        {currentTier?.benefits && (
          <View style={styles.benefitsRow}>
            <MaterialCommunityIcons name="star-circle" size={14} color={COLORS.primary} />
            <Text style={styles.benefitsText}>{currentTier.benefits}</Text>
          </View>
        )}
        {currentTier && (
          <View style={styles.tierStatsRow}>
            <View style={styles.tierStat}>
              <Text style={styles.tierStatValue}>{(currentTier.cashback_rate * 100).toFixed(0)}%</Text>
              <Text style={styles.tierStatLabel}>Cashback</Text>
            </View>
            <View style={styles.tierStatDivider} />
            <View style={styles.tierStat}>
              <Text style={styles.tierStatValue}>{currentTier.points_multiplier}x</Text>
              <Text style={styles.tierStatLabel}>Points Multiplier</Text>
            </View>
          </View>
        )}
      </View>

      {/* Gamification Stats */}
      {stats && (
        <View style={[styles.statsRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.statsItem}>
            <MaterialCommunityIcons name="fire" size={22} color={COLORS.error} />
            <Text style={styles.statsItemValue}>{stats.streak_weeks}w</Text>
            <Text style={styles.statsItemLabel}>Streak</Text>
          </View>
          <View style={styles.statsItem}>
            <MaterialCommunityIcons name="lightning-bolt" size={22} color={COLORS.accentDark} />
            <Text style={styles.statsItemValue}>{stats.xp_total.toLocaleString()}</Text>
            <Text style={styles.statsItemLabel}>XP</Text>
          </View>
          <View style={styles.statsItem}>
            <MaterialCommunityIcons name="medal" size={22} color={COLORS.secondary} />
            <Text style={styles.statsItemValue}>{stats.badge_count}</Text>
            <Text style={styles.statsItemLabel}>Badges</Text>
          </View>
          <View style={styles.statsItem}>
            <MaterialCommunityIcons name="trophy" size={22} color={COLORS.accentDark} />
            <Text style={styles.statsItemValue}>{stats.level}</Text>
            <Text style={styles.statsItemLabel}>Level</Text>
          </View>
        </View>
      )}

      {/* Available Rewards */}
      {rewards.length > 0 && (
        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Available Rewards</Text>
          <View style={styles.rewardsGrid}>
            {rewards.map((reward) => (
              <View key={reward.id} style={[styles.rewardCard, { backgroundColor: theme.card }]}>
                <MaterialCommunityIcons
                  name={(REWARD_ICONS[reward.reward_type] || 'gift') as any}
                  size={28}
                  color={COLORS.primary}
                />
                <Text style={styles.rewardName} numberOfLines={2}>{reward.name}</Text>
                {reward.description && (
                  <Text style={styles.rewardDesc} numberOfLines={2}>{reward.description}</Text>
                )}
                <Text style={styles.rewardCost}>{reward.points_cost.toLocaleString()} pts</Text>
                {reward.min_tier !== 'bronze' && (
                  <View style={[styles.minTierBadge, { backgroundColor: `${TIER_COLORS[reward.min_tier] || COLORS.gray300}30` }]}>
                    <Text style={[styles.minTierText, { color: TIER_COLORS[reward.min_tier] || COLORS.gray600 }]}>
                      {reward.min_tier.charAt(0).toUpperCase() + reward.min_tier.slice(1)}+
                    </Text>
                  </View>
                )}
                <TouchableOpacity
                  style={[
                    styles.redeemButton,
                    (redeemingId === reward.id || (balance && balance.points_balance < reward.points_cost)) && { opacity: 0.5 },
                  ]}
                  onPress={() => handleRedeem(reward)}
                  disabled={redeemingId === reward.id}
                >
                  {redeemingId === reward.id ? (
                    <ActivityIndicator size="small" color={COLORS.white} />
                  ) : (
                    <Text style={styles.redeemButtonText}>Redeem</Text>
                  )}
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Badges Earned */}
      {badges.length > 0 && (
        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Badges Earned</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.badgesRow}>
              {badges.map((badge) => {
                const visual = getBadgeVisual(badge.badge_type);
                return (
                  <View key={badge.id} style={styles.badgeItem}>
                    <View style={[styles.badgeCircle, { backgroundColor: `${visual.color}20` }]}>
                      <MaterialCommunityIcons name={visual.icon as any} size={24} color={visual.color} />
                    </View>
                    <Text style={styles.badgeLabel} numberOfLines={1}>
                      {badge.badge_type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                    </Text>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      )}

      {/* Leaderboard */}
      {leaderboard.length > 0 && (
        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Leaderboard</Text>
          {leaderboard.map((entry) => (
            <View key={entry.rank} style={[styles.leaderboardRow, { backgroundColor: theme.card }]}>
              <View style={[
                styles.rankBadge,
                entry.rank <= 3 && { backgroundColor: entry.rank === 1 ? '#FFD700' : entry.rank === 2 ? '#C0C0C0' : '#CD7F32' },
              ]}>
                <Text style={[styles.rankText, entry.rank <= 3 && { color: COLORS.white }]}>
                  {entry.rank}
                </Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.leaderName}>{entry.name}</Text>
                <Text style={styles.leaderLevel}>{entry.level}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.leaderXp}>{entry.xp.toLocaleString()} XP</Text>
                <Text style={styles.leaderStreak}>{entry.streak}w streak</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Rewards History */}
      {myRewards.length > 0 && (
        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Rewards History</Text>
          {myRewards.map((ur) => {
            const matchedReward = rewards.find((r) => r.id === ur.reward_id);
            return (
              <View key={ur.id} style={[styles.historyCard, { backgroundColor: theme.card }]}>
                <MaterialCommunityIcons
                  name={ur.is_used ? 'check-circle' : 'ticket-confirmation'}
                  size={22}
                  color={ur.is_used ? COLORS.success : COLORS.primary}
                />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.historyName}>
                    {matchedReward?.name || 'Reward'}
                  </Text>
                  <Text style={styles.historyDate}>
                    Redeemed {new Date(ur.redeemed_at).toLocaleDateString()}
                    {ur.code ? ` - Code: ${ur.code}` : ''}
                  </Text>
                </View>
                <View style={[styles.historyStatusBadge, { backgroundColor: ur.is_used ? `${COLORS.success}20` : `${COLORS.primary}20` }]}>
                  <Text style={[styles.historyStatusText, { color: ur.is_used ? COLORS.success : COLORS.primary }]}>
                    {ur.is_used ? 'Used' : 'Active'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.gray50,
  },
  scrollContent: {
    padding: 16,
  },
  // Points Card
  pointsCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.gray100,
    ...SHADOWS.small,
  },
  pointsCardTop: {
    alignItems: 'center',
    marginBottom: 16,
  },
  pointsLabel: {
    fontSize: 14,
    color: COLORS.gray500,
    marginTop: 8,
  },
  pointsValue: {
    fontSize: 36,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: 4,
  },
  tierSection: {
    marginBottom: 12,
  },
  tierRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  tierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tierName: {
    fontSize: 14,
    fontWeight: '700',
  },
  nextTierText: {
    fontSize: 12,
    color: COLORS.gray500,
  },
  progressBarBg: {
    height: 8,
    backgroundColor: COLORS.gray200,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 4,
  },
  progressText: {
    fontSize: 11,
    color: COLORS.gray500,
    marginTop: 6,
    textAlign: 'center',
  },
  benefitsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: `${COLORS.primary}10`,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  benefitsText: {
    fontSize: 12,
    color: COLORS.primary,
    flex: 1,
  },
  tierStatsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
  },
  tierStat: {
    flex: 1,
    alignItems: 'center',
  },
  tierStatValue: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
  },
  tierStatLabel: {
    fontSize: 11,
    color: COLORS.gray500,
    marginTop: 2,
  },
  tierStatDivider: {
    width: 1,
    height: 30,
    backgroundColor: COLORS.gray200,
  },
  // Gamification Stats
  statsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.gray100,
    gap: 8,
  },
  statsItem: {
    flex: 1,
    alignItems: 'center',
  },
  statsItemValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
    marginTop: 4,
  },
  statsItemLabel: {
    fontSize: 10,
    color: COLORS.gray500,
    marginTop: 2,
  },
  // Sections
  sectionContainer: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 12,
  },
  // Rewards Grid
  rewardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  rewardCard: {
    width: '47%',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.gray100,
    alignItems: 'center',
    ...SHADOWS.small,
  },
  rewardName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
    textAlign: 'center',
    marginTop: 8,
  },
  rewardDesc: {
    fontSize: 11,
    color: COLORS.gray500,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  rewardCost: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.accentDark,
    marginTop: 6,
  },
  minTierBadge: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  minTierText: {
    fontSize: 10,
    fontWeight: '600',
  },
  redeemButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 20,
    marginTop: 10,
    width: '100%',
    alignItems: 'center',
  },
  redeemButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  // Badges
  badgesRow: {
    flexDirection: 'row',
    gap: 14,
    paddingRight: 16,
  },
  badgeItem: {
    alignItems: 'center',
    width: 76,
  },
  badgeCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeLabel: {
    fontSize: 10,
    color: COLORS.gray700,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 6,
  },
  // Leaderboard
  leaderboardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.gray100,
  },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.gray200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rankText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray700,
  },
  leaderName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  leaderLevel: {
    fontSize: 11,
    color: COLORS.gray500,
    marginTop: 2,
  },
  leaderXp: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  leaderStreak: {
    fontSize: 11,
    color: COLORS.gray500,
    marginTop: 2,
  },
  // History
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.gray100,
  },
  historyName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.gray900,
  },
  historyDate: {
    fontSize: 11,
    color: COLORS.gray500,
    marginTop: 2,
  },
  historyStatusBadge: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  historyStatusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  // Error
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    backgroundColor: COLORS.gray50,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
    marginTop: 16,
  },
  errorMessage: {
    fontSize: 14,
    color: COLORS.gray500,
    textAlign: 'center',
    marginTop: 8,
  },
  retryButton: {
    flexDirection: 'row',
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
  },
  retryText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
});
