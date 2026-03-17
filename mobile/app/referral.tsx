import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Share,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { COLORS, SHADOWS } from '../constants/colors';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { useRefreshControl } from '../hooks/useRefreshControl';
import { SkeletonLoader } from '../components/SkeletonLoader';
import {
  ReferralService,
  ReferralStats,
  ReferredFriend,
} from '../services/referral';

const REWARD_PER_REFERRAL = 500;

export default function ReferralScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [referralCode, setReferralCode] = useState<string>('');
  const [stats, setStats] = useState<ReferralStats | null>(null);
  const [friends, setFriends] = useState<ReferredFriend[]>([]);
  const [copied, setCopied] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [codeData, statsData, friendsData] = await Promise.all([
        ReferralService.getCode().catch(() => null),
        ReferralService.getStats().catch(() => null),
        ReferralService.getReferredFriends().catch(() => []),
      ]);

      if (codeData) {
        setReferralCode(codeData.code);
      } else {
        // Fallback: generate code from user info
        const fallback = `TS${(user?.name || 'USER').replace(/\s/g, '').substring(0, 4).toUpperCase()}${Math.floor(1000 + Math.random() * 9000)}`;
        setReferralCode(fallback);
      }

      setStats(statsData);
      setFriends(Array.isArray(friendsData) ? friendsData : []);
    } catch (err) {
      console.error('Error fetching referral data:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const { refreshControlProps } = useRefreshControl(fetchData);

  const handleCopyCode = async () => {
    try {
      await Clipboard.setStringAsync(referralCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      Alert.alert('Error', 'Could not copy code');
    }
  };

  const handleShare = async () => {
    try {
      const message = `Join TravelSaver and get KES 200! Use my code: ${referralCode}`;
      await Share.share({
        message,
        title: 'TravelSaver Referral',
      });
      // Track the share
      ReferralService.shareCode().catch(() => {});
    } catch (err: any) {
      if (err.message !== 'User did not share') {
        Alert.alert('Error', 'Could not open share dialog');
      }
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => router.back()}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Invite Friends</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={{ padding: 16 }}>
          <SkeletonLoader width="100%" height={160} borderRadius={16} />
          <View style={{ marginTop: 16 }}>
            <SkeletonLoader variant="list-item" count={3} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Invite Friends</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl {...refreshControlProps} />}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Referral Code Card */}
        <View style={[styles.codeCard, { backgroundColor: theme.card }]}>
          <MaterialCommunityIcons name="gift-outline" size={40} color={COLORS.primary} />
          <Text style={[styles.codeLabel, { color: theme.text }]}>Your Referral Code</Text>
          <Text style={styles.codeValue}>{referralCode}</Text>
          <View style={styles.codeActions}>
            <TouchableOpacity style={styles.copyButton} onPress={handleCopyCode}>
              <MaterialCommunityIcons
                name={copied ? 'check' : 'content-copy'}
                size={18}
                color={COLORS.primary}
              />
              <Text style={styles.copyButtonText}>
                {copied ? 'Copied!' : 'Copy'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.shareButton} onPress={handleShare}>
              <MaterialCommunityIcons name="share-variant" size={18} color={COLORS.white} />
              <Text style={styles.shareButtonText}>Share</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Stats */}
        <View style={[styles.statsContainer, { backgroundColor: theme.card }]}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>
              {stats?.total_invites_sent ?? 0}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Invites Sent</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>
              {stats?.successful_referrals ?? 0}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Joined</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: COLORS.success }]}>
              KES {(stats?.total_earned ?? 0).toLocaleString()}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Earned</Text>
          </View>
        </View>

        {/* Rewards Breakdown */}
        <View style={[styles.rewardBreakdown, { backgroundColor: theme.card }]}>
          <View style={styles.rewardBreakdownHeader}>
            <MaterialCommunityIcons name="cash-multiple" size={22} color={COLORS.accentDark} />
            <Text style={[styles.rewardBreakdownTitle, { color: theme.text }]}>
              Rewards Breakdown
            </Text>
          </View>
          <View style={[styles.rewardRow, { borderBottomColor: theme.border }]}>
            <Text style={[styles.rewardRowLabel, { color: theme.textSecondary }]}>Per successful referral</Text>
            <Text style={styles.rewardRowValue}>KES {REWARD_PER_REFERRAL}</Text>
          </View>
          <View style={[styles.rewardRow, { borderBottomColor: theme.border }]}>
            <Text style={[styles.rewardRowLabel, { color: theme.textSecondary }]}>Your friend gets</Text>
            <Text style={styles.rewardRowValue}>KES 200</Text>
          </View>
          <View style={[styles.rewardRow, { borderBottomWidth: 0 }]}>
            <Text style={[styles.rewardRowLabel, { color: theme.textSecondary }]}>Max referrals</Text>
            <Text style={styles.rewardRowValue}>Unlimited</Text>
          </View>
        </View>

        {/* Referred Friends */}
        {friends.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              Referred Friends ({friends.length})
            </Text>
            {friends.map((friend) => (
              <View key={friend.id} style={[styles.friendCard, { backgroundColor: theme.card }]}>
                <View style={[
                  styles.friendAvatar,
                  { backgroundColor: friend.status === 'joined' ? `${COLORS.success}20` : `${COLORS.accent}20` },
                ]}>
                  <MaterialCommunityIcons
                    name="account"
                    size={22}
                    color={friend.status === 'joined' ? COLORS.success : COLORS.accent}
                  />
                </View>
                <View style={styles.friendInfo}>
                  <Text style={[styles.friendName, { color: theme.text }]}>{friend.name}</Text>
                  <Text style={[styles.friendDate, { color: theme.textSecondary }]}>
                    {new Date(friend.referred_at).toLocaleDateString()}
                  </Text>
                </View>
                <View style={[
                  styles.statusBadge,
                  {
                    backgroundColor: friend.status === 'joined'
                      ? `${COLORS.success}15`
                      : `${COLORS.accent}15`,
                  },
                ]}>
                  <Text style={[
                    styles.statusText,
                    {
                      color: friend.status === 'joined'
                        ? COLORS.success
                        : COLORS.accentDark,
                    },
                  ]}>
                    {friend.status === 'joined' ? 'Joined' : 'Pending'}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* How It Works */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>How It Works</Text>
          <View style={[styles.howItWorksCard, { backgroundColor: theme.card }]}>
            {[
              {
                icon: 'share-variant' as const,
                title: 'Share Your Code',
                description: 'Send your unique referral code to friends and family.',
              },
              {
                icon: 'account-plus' as const,
                title: 'Friend Signs Up',
                description: 'Your friend creates a TravelSaver account using your code.',
              },
              {
                icon: 'cash' as const,
                title: 'Both Get Rewarded',
                description: `You earn KES ${REWARD_PER_REFERRAL} and your friend gets KES 200 bonus.`,
              },
            ].map((step, index) => (
              <View
                key={index}
                style={[
                  styles.howItWorksStep,
                  index < 2 && [styles.howItWorksStepBorder, { borderBottomColor: theme.border }],
                ]}
              >
                <View style={styles.stepIconContainer}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>{index + 1}</Text>
                  </View>
                  <MaterialCommunityIcons
                    name={step.icon}
                    size={24}
                    color={COLORS.primary}
                  />
                </View>
                <View style={styles.stepContent}>
                  <Text style={[styles.stepTitle, { color: theme.text }]}>{step.title}</Text>
                  <Text style={[styles.stepDescription, { color: theme.textSecondary }]}>{step.description}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
  },
  // Code Card
  codeCard: {
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    ...SHADOWS.medium,
  },
  codeLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
  },
  codeValue: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 3,
    marginTop: 8,
    marginBottom: 16,
  },
  codeActions: {
    flexDirection: 'row',
    gap: 12,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}10`,
  },
  copyButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  shareButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
  // Stats
  statsContainer: {
    flexDirection: 'row',
    borderRadius: 12,
    paddingVertical: 16,
    marginBottom: 16,
    ...SHADOWS.small,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.primary,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 40,
  },
  // Reward Breakdown
  rewardBreakdown: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    ...SHADOWS.small,
  },
  rewardBreakdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  rewardBreakdownTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  rewardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  rewardRowLabel: {
    fontSize: 14,
  },
  rewardRowValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  // Section
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  // Friend Card
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    ...SHADOWS.small,
  },
  friendAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  friendInfo: {
    flex: 1,
    marginLeft: 12,
  },
  friendName: {
    fontSize: 14,
    fontWeight: '600',
  },
  friendDate: {
    fontSize: 11,
    marginTop: 2,
  },
  statusBadge: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  // How It Works
  howItWorksCard: {
    borderRadius: 12,
    padding: 16,
    ...SHADOWS.small,
  },
  howItWorksStep: {
    flexDirection: 'row',
    paddingVertical: 14,
  },
  howItWorksStepBorder: {
    borderBottomWidth: 1,
  },
  stepIconContainer: {
    alignItems: 'center',
    width: 48,
  },
  stepNumber: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  stepNumberText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.white,
  },
  stepContent: {
    flex: 1,
    marginLeft: 12,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  stepDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
});
