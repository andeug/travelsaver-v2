import React, { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useRefreshControl } from '../../hooks/useRefreshControl';
import { ApiClient } from '../../services/api';
import { StorageService } from '../../services/storage';
import { ErrorFallback } from '../../components/ErrorFallback';
import { SkeletonLoader } from '../../components/SkeletonLoader';

const TIER_LEVELS = [
  { name: 'Bronze', minPoints: 0 },
  { name: 'Silver', minPoints: 1000 },
  { name: 'Gold', minPoints: 5000 },
  { name: 'Platinum', minPoints: 10000 },
];

export default function ProfileScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [profileLoading, setProfileLoading] = React.useState(false);

  const refreshProfile = useCallback(async () => {
    setProfileError(null);
    setProfileLoading(true);
    try {
      const meResponse = await ApiClient.get<any>('/auth/me', { timeout: 5000 });
      if (meResponse.success && meResponse.data) {
        const me = meResponse.data;
        const freshUser = {
          id: me.id,
          email: me.email,
          name: me.full_name || me.name,
          tier: me.tier || 'bronze',
          totalSavings: me.total_savings || 0,
          tripsCount: me.trips_count || 0,
          points: me.points || 0,
        };
        await StorageService.setSecure('user_data', JSON.stringify(freshUser));
      }
    } catch (e: any) {
      console.error('Profile refresh error:', e);
      setProfileError(e.message || 'Failed to refresh profile');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const { refreshControlProps } = useRefreshControl(refreshProfile);

  const currentTier = user?.tier || 'bronze';
  const currentTierIndex = TIER_LEVELS.findIndex(
    (t) => t.name.toLowerCase() === currentTier
  );
  const nextTierIndex = Math.min(currentTierIndex + 1, TIER_LEVELS.length - 1);
  const points = user?.points || 3500;
  const pointsForNextTier =
    TIER_LEVELS[nextTierIndex].minPoints -
    TIER_LEVELS[currentTierIndex].minPoints;
  const currentTierPoints =
    points - TIER_LEVELS[currentTierIndex].minPoints;
  const tierProgress = Math.min(
    (currentTierPoints / pointsForNextTier) * 100,
    100
  );

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', onPress: () => {} },
      {
        text: 'Logout',
        onPress: async () => {
          await logout();
          router.replace('/auth/login');
        },
        style: 'destructive',
      },
    ]);
  };

  const menuItems = [
    {
      icon: 'pencil',
      label: 'Edit Profile',
      onPress: () => router.push('/profile/edit'),
    },
    {
      icon: 'calendar-check',
      label: 'My Bookings',
      onPress: () => router.push('/profile/bookings'),
    },
    {
      icon: 'gift',
      label: 'Rewards',
      onPress: () => router.push('/profile/rewards'),
    },
    {
      icon: 'account-multiple-plus',
      label: 'Invite Friends',
      onPress: () => router.push('/referral'),
    },
    {
      icon: 'shield-check',
      label: 'Travel Insurance',
      onPress: () => router.push('/insurance'),
    },
    {
      icon: 'help-circle',
      label: 'Support',
      onPress: () => router.push('/support'),
    },
    {
      icon: 'cog',
      label: 'Settings',
      onPress: () => router.push('/profile/settings'),
    },
  ];

  if (!user) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Profile</Text>
        </View>
        <ErrorFallback
          message="Unable to load your profile. Please log in again."
          icon="account-alert-outline"
          onRetry={refreshProfile}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]}>Profile</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} refreshControl={<RefreshControl {...refreshControlProps} />}>
        {/* Profile error banner */}
        {profileError && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, backgroundColor: '#FEF3C7' }}>
            <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#92400E" />
            <Text style={{ fontSize: 13, fontWeight: '600', color: '#92400E', flex: 1 }}>Could not refresh profile. Showing cached data.</Text>
          </View>
        )}

        {/* Profile Header */}
        <View style={[styles.profileCard, { backgroundColor: theme.card }]}>
          <View style={styles.profileContent}>
            <View style={styles.avatarContainer}>
              <Image
                source={{
                  uri: user?.avatar ||
                    'https://via.placeholder.com/100?text=' +
                    (user?.name?.charAt(0) || 'U'),
                }}
                style={styles.avatar}
              />
              <View style={styles.tierBadge}>
                <Text style={styles.tierBadgeText}>
                  {currentTier.charAt(0).toUpperCase()}
                </Text>
              </View>
            </View>

            <View style={styles.profileInfo}>
              <Text style={styles.userName}>{user?.name || 'User'}</Text>
              <Text style={styles.userEmail}>{user?.email}</Text>
              <View style={styles.tierContainer}>
                <MaterialCommunityIcons
                  name="crown"
                  size={14}
                  color={COLORS.accentDark}
                />
                <Text style={styles.tierName}>
                  {currentTier.charAt(0).toUpperCase() + currentTier.slice(1)}{' '}
                  Member
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.editButton}
              onPress={() => router.push('/profile/edit')}
            >
              <MaterialCommunityIcons
                name="pencil"
                size={18}
                color={COLORS.primary}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Stats */}
        <View style={[styles.statsContainer, { backgroundColor: theme.card }]}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{user?.tripsCount || 0}</Text>
            <Text style={styles.statLabel}>Trips</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>
              KES {(user?.totalSavings || 0).toLocaleString()}
            </Text>
            <Text style={styles.statLabel}>Saved</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{points}</Text>
            <Text style={styles.statLabel}>Points</Text>
          </View>
        </View>

        {/* Tier Progress */}
        {currentTierIndex < TIER_LEVELS.length - 1 && (
          <View style={[styles.tierSection, { backgroundColor: theme.card }]}>
            <View style={styles.tierHeader}>
              <Text style={styles.tierProgressLabel}>
                {TIER_LEVELS[currentTierIndex].name} →{' '}
                {TIER_LEVELS[nextTierIndex].name}
              </Text>
              <Text style={styles.tierPoints}>
                {Math.round(currentTierPoints)}/{pointsForNextTier} points
              </Text>
            </View>
            <View style={styles.tierProgressTrack}>
              <View style={[styles.tierProgressFill, { width: `${tierProgress}%` }]} />
            </View>
          </View>
        )}

        {/* Menu Items */}
        <View style={[styles.menuSection, { backgroundColor: theme.card }]}>
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={index}
              style={[
                styles.menuItem,
                index !== menuItems.length - 1 &&
                styles.menuItemBorder,
              ]}
              onPress={item.onPress}
            >
              <View style={styles.menuItemContent}>
                <MaterialCommunityIcons
                  name={item.icon as any}
                  size={24}
                  color={COLORS.primary}
                  style={styles.menuIcon}
                />
                <Text style={styles.menuLabel}>{item.label}</Text>
              </View>
              <MaterialCommunityIcons
                name="chevron-right"
                size={24}
                color={COLORS.gray300}
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* Logout Button */}
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <MaterialCommunityIcons
            name="logout"
            size={20}
            color={COLORS.error}
          />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>

        <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
          <Text style={styles.appVersion}>TravelSaver v1.0.0</Text>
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
  profileCard: {
    marginHorizontal: 16,
    marginVertical: 16,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 20,
    ...SHADOWS.medium,
  },
  profileContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: `${COLORS.primary}20`,
  },
  tierBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.accentDark,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: COLORS.white,
  },
  tierBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  profileInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 13,
    color: COLORS.gray500,
    marginBottom: 8,
  },
  tierContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tierName: {
    fontSize: 12,
    color: COLORS.accentDark,
    fontWeight: '600',
  },
  editButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statsContainer: {
    marginHorizontal: 16,
    marginVertical: 12,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    ...SHADOWS.small,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.gray600,
    fontWeight: '600',
  },
  divider: {
    width: 1,
    height: 40,
    backgroundColor: COLORS.gray200,
  },
  tierSection: {
    marginHorizontal: 16,
    marginVertical: 12,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    ...SHADOWS.small,
  },
  tierHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  tierProgressLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  tierPoints: {
    fontSize: 12,
    color: COLORS.gray600,
    fontWeight: '600',
  },
  tierProgressTrack: {
    height: 8,
    backgroundColor: COLORS.gray100,
    borderRadius: 4,
  },
  tierProgressFill: {
    height: 8,
    backgroundColor: COLORS.accentDark,
    borderRadius: 4,
  },
  menuSection: {
    marginVertical: 12,
    marginHorizontal: 16,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  menuItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  menuItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuIcon: {},
  menuLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.gray900,
  },
  logoutButton: {
    marginHorizontal: 16,
    marginVertical: 12,
    backgroundColor: `${COLORS.error}15`,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.error,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 20,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    marginTop: 20,
  },
  appVersion: {
    fontSize: 12,
    color: COLORS.gray500,
    fontWeight: '500',
  },
});
