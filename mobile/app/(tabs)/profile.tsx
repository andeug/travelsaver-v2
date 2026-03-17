import React, { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useAppStore } from '../../stores/appStore';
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
  const { theme, isDark } = useTheme();
  const storeTheme = useAppStore((s) => s.theme);
  const setStoreTheme = useAppStore((s) => s.setTheme);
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

  const toggleTheme = () => {
    setStoreTheme(storeTheme === 'dark' ? 'light' : 'dark');
  };

  const userName = user?.name || 'User';
  const userInitial = userName.charAt(0).toUpperCase();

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
      icon: 'lock-reset',
      label: 'Change Password',
      onPress: () => router.push('/profile/change-password'),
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

        {/* Profile Header with Gradient */}
        <LinearGradient
          colors={[COLORS.primary, COLORS.primaryLight]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileGradient}
        >
          <View style={[styles.profileCard, { backgroundColor: theme.card }]}>
            <View style={styles.profileContent}>
              <View style={styles.avatarContainer}>
                <View style={[styles.avatar, { backgroundColor: `${theme.primary}25` }]}>
                  <Text style={[styles.avatarInitial, { color: theme.primary }]}>{userInitial}</Text>
                </View>
                <View style={[styles.tierBadge, { borderColor: theme.card }]}>
                  <Text style={styles.tierBadgeText}>
                    {currentTier.charAt(0).toUpperCase()}
                  </Text>
                </View>
              </View>

              <View style={styles.profileInfo}>
                <Text style={[styles.userName, { color: theme.text }]}>{userName}</Text>
                <Text style={[styles.userEmail, { color: theme.textSecondary }]}>{user?.email}</Text>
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
                style={[styles.editButton, { backgroundColor: `${theme.primary}15` }]}
                onPress={() => router.push('/profile/edit')}
              >
                <MaterialCommunityIcons
                  name="pencil"
                  size={18}
                  color={theme.primary}
                />
              </TouchableOpacity>
            </View>
          </View>
        </LinearGradient>

        {/* Stats */}
        <View style={[styles.statsContainer, { backgroundColor: theme.card }]}>
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: theme.primary }]}>{user?.tripsCount || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Trips</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: theme.primary }]}>
              KES {(user?.totalSavings || 0).toLocaleString()}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Saved</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: theme.primary }]}>{points}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Points</Text>
          </View>
        </View>

        {/* Tier Progress */}
        {currentTierIndex < TIER_LEVELS.length - 1 && (
          <View style={[styles.tierSection, { backgroundColor: theme.card }]}>
            <View style={styles.tierHeader}>
              <Text style={[styles.tierProgressLabel, { color: theme.text }]}>
                {TIER_LEVELS[currentTierIndex].name} →{' '}
                {TIER_LEVELS[nextTierIndex].name}
              </Text>
              <Text style={[styles.tierPoints, { color: theme.textSecondary }]}>
                {Math.round(currentTierPoints)}/{pointsForNextTier} points
              </Text>
            </View>
            <View style={[styles.tierProgressTrack, { backgroundColor: theme.border }]}>
              <View style={[styles.tierProgressFill, { width: `${tierProgress}%`, backgroundColor: theme.primary }]} />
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
                [styles.menuItemBorder, { borderBottomColor: theme.border }],
              ]}
              onPress={item.onPress}
            >
              <View style={styles.menuItemContent}>
                <MaterialCommunityIcons
                  name={item.icon as any}
                  size={24}
                  color={theme.primary}
                  style={styles.menuIcon}
                />
                <Text style={[styles.menuLabel, { color: theme.text }]}>{item.label}</Text>
              </View>
              <MaterialCommunityIcons
                name="chevron-right"
                size={24}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
          ))}

          {/* Dark Mode Toggle */}
          <View
            style={[
              styles.menuItem,
              { borderTopWidth: 1, borderTopColor: theme.border },
            ]}
          >
            <View style={styles.menuItemContent}>
              <MaterialCommunityIcons
                name={isDark ? 'weather-night' : 'white-balance-sunny'}
                size={24}
                color={theme.primary}
                style={styles.menuIcon}
              />
              <Text style={[styles.menuLabel, { color: theme.text }]}>Dark Mode</Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ false: theme.border, true: `${theme.primary}60` }}
              thumbColor={isDark ? theme.primary : '#f4f3f4'}
            />
          </View>
        </View>

        {/* Logout Button */}
        <TouchableOpacity
          style={[styles.logoutButton, { backgroundColor: `${theme.error}15` }]}
          onPress={handleLogout}
        >
          <MaterialCommunityIcons
            name="logout"
            size={20}
            color={theme.error}
          />
          <Text style={[styles.logoutText, { color: theme.error }]}>Logout</Text>
        </TouchableOpacity>

        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          <Text style={[styles.appVersion, { color: theme.textSecondary }]}>TravelSaver v2.0.0</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
  },
  profileGradient: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 4,
    borderRadius: 16,
    padding: 3,
  },
  profileCard: {
    borderRadius: 14,
    padding: 20,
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
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    fontSize: 32,
    fontWeight: '700',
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
  },
  tierBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  profileInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 13,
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
    justifyContent: 'center',
    alignItems: 'center',
  },
  statsContainer: {
    marginHorizontal: 16,
    marginVertical: 12,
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
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  divider: {
    width: 1,
    height: 40,
  },
  tierSection: {
    marginHorizontal: 16,
    marginVertical: 12,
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
  },
  tierPoints: {
    fontSize: 12,
    fontWeight: '600',
  },
  tierProgressTrack: {
    height: 8,
    borderRadius: 4,
  },
  tierProgressFill: {
    height: 8,
    borderRadius: 4,
  },
  menuSection: {
    marginVertical: 12,
    marginHorizontal: 16,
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
  },
  logoutButton: {
    marginHorizontal: 16,
    marginVertical: 12,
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
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 20,
    borderTopWidth: 1,
    marginTop: 20,
  },
  appVersion: {
    fontSize: 12,
    fontWeight: '500',
  },
});
