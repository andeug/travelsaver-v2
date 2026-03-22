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
  Modal,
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
import { ErrorFallback } from '../../components/ErrorFallback';
import { SkeletonLoader } from '../../components/SkeletonLoader';

const TIER_LEVELS = [
  { name: 'Bronze', minPoints: 0, color: '#CD7F32', icon: 'shield' as const },
  { name: 'Silver', minPoints: 1000, color: '#C0C0C0', icon: 'shield-half-full' as const },
  { name: 'Gold', minPoints: 5000, color: '#FFD700', icon: 'shield-star' as const },
  { name: 'Platinum', minPoints: 10000, color: '#E5E4E2', icon: 'shield-crown' as const },
];

export default function ProfileScreen() {
  const { theme, isDark } = useTheme();
  const storeTheme = useAppStore((s) => s.theme);
  const setStoreTheme = useAppStore((s) => s.setTheme);
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [profileLoading, setProfileLoading] = React.useState(false);
  const [showLogoutModal, setShowLogoutModal] = React.useState(false);
  const [dashData, setDashData] = React.useState<any>(null);

  const refreshProfile = useCallback(async () => {
    setProfileError(null);
    setProfileLoading(true);
    try {
      await refreshUser();
      // Fetch dashboard data for stats
      const { AuthService } = require('../../services/auth');
      try {
        const dash = await AuthService.getDashboard();
        setDashData(dash);
      } catch { /* non-fatal */ }
    } catch (e: any) {
      console.error('Profile refresh error:', e);
      setProfileError(e.message || 'Failed to refresh profile');
    } finally {
      setProfileLoading(false);
    }
  }, [refreshUser]);

  React.useEffect(() => {
    const { AuthService } = require('../../services/auth');
    AuthService.getDashboard().then(setDashData).catch(() => {});
  }, []);

  const { refreshControlProps } = useRefreshControl(refreshProfile);

  const currentTier = user?.tier || 'bronze';
  const currentTierIndex = TIER_LEVELS.findIndex(
    (t) => t.name.toLowerCase() === currentTier
  );
  const tierInfo = TIER_LEVELS[Math.max(currentTierIndex, 0)];
  const nextTierIndex = Math.min(currentTierIndex + 1, TIER_LEVELS.length - 1);
  const points = user?.points || 0;
  const pointsForNextTier =
    TIER_LEVELS[nextTierIndex].minPoints -
    TIER_LEVELS[Math.max(currentTierIndex, 0)].minPoints;
  const currentTierPoints =
    points - TIER_LEVELS[Math.max(currentTierIndex, 0)].minPoints;
  const tierProgress = pointsForNextTier > 0
    ? Math.min((currentTierPoints / pointsForNextTier) * 100, 100)
    : 100;

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    setShowLogoutModal(false);
    await logout();
    router.replace('/auth/login');
  };

  const toggleTheme = () => {
    setStoreTheme(storeTheme === 'dark' ? 'light' : 'dark');
  };

  const userName = user?.name || 'User';
  const userInitials = userName
    .split(' ')
    .slice(0, 2)
    .map((n: string) => n.charAt(0).toUpperCase())
    .join('');

  const menuSections = [
    {
      title: 'Account',
      items: [
        { icon: 'account-edit-outline' as const, label: 'Edit Profile', onPress: () => router.push('/profile/edit') },
        { icon: 'calendar-check-outline' as const, label: 'My Bookings', onPress: () => router.push('/profile/bookings'), badge: user?.tripsCount },
        { icon: 'gift-outline' as const, label: 'Rewards', onPress: () => router.push('/profile/rewards') },
        { icon: 'account-multiple-plus-outline' as const, label: 'Invite Friends', onPress: () => router.push('/referral') },
      ],
    },
    {
      title: 'Services',
      items: [
        { icon: 'shield-check-outline' as const, label: 'Travel Insurance', onPress: () => router.push('/insurance') },
        { icon: 'lock-reset' as const, label: 'Change Password', onPress: () => router.push('/profile/change-password') },
      ],
    },
    {
      title: 'Help',
      items: [
        { icon: 'help-circle-outline' as const, label: 'Support & FAQ', onPress: () => router.push('/support') },
        { icon: 'chat-processing-outline' as const, label: 'Live Chat', onPress: () => router.push('/chat') },
        { icon: 'cog-outline' as const, label: 'Settings', onPress: () => router.push('/profile/settings') },
      ],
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
          <View style={styles.errorBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#92400E" />
            <Text style={styles.errorBannerText}>Could not refresh profile. Showing cached data.</Text>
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
              <TouchableOpacity style={styles.avatarContainer} onPress={() => router.push('/profile/edit')} activeOpacity={0.8}>
                <View style={[styles.avatar, { backgroundColor: `${theme.primary}20` }]}>
                  <Text style={[styles.avatarInitial, { color: theme.primary }]}>{userInitials}</Text>
                </View>
                <View style={[styles.tierBadge, { borderColor: theme.card, backgroundColor: tierInfo.color }]}>
                  <MaterialCommunityIcons
                    name="crown"
                    size={12}
                    color="#FFFFFF"
                  />
                </View>
              </TouchableOpacity>

              <View style={styles.profileInfo}>
                <Text style={[styles.userName, { color: theme.text }]}>{userName}</Text>
                <Text style={[styles.userEmail, { color: theme.textSecondary }]}>{user?.email}</Text>
                <View style={[styles.tierChip, { backgroundColor: `${tierInfo.color}20` }]}>
                  <MaterialCommunityIcons
                    name={tierInfo.icon}
                    size={14}
                    color={tierInfo.color}
                  />
                  <Text style={[styles.tierName, { color: tierInfo.color }]}>
                    {currentTier.charAt(0).toUpperCase() + currentTier.slice(1)} Member
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.editButton, { backgroundColor: `${theme.primary}12` }]}
                onPress={() => router.push('/profile/edit')}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons
                  name="pencil-outline"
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
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: theme.primary }]}>
              KES {(user?.totalSavings || 0).toLocaleString()}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Saved</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: theme.primary }]}>{points.toLocaleString()}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Points</Text>
          </View>
        </View>

        {/* Tier Progress */}
        {currentTierIndex < TIER_LEVELS.length - 1 && (
          <View style={[styles.tierSection, { backgroundColor: theme.card }]}>
            <View style={styles.tierHeader}>
              <View style={styles.tierHeaderLeft}>
                <MaterialCommunityIcons name="trending-up" size={16} color={theme.primary} />
                <Text style={[styles.tierProgressLabel, { color: theme.text }]}>
                  Next: {TIER_LEVELS[nextTierIndex].name}
                </Text>
              </View>
              <Text style={[styles.tierPoints, { color: theme.textSecondary }]}>
                {Math.round(currentTierPoints).toLocaleString()}/{pointsForNextTier.toLocaleString()}
              </Text>
            </View>
            <View style={[styles.tierProgressTrack, { backgroundColor: theme.border }]}>
              <LinearGradient
                colors={[COLORS.primary, COLORS.primaryLight]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.tierProgressFill, { width: `${tierProgress}%` }]}
              />
            </View>
            <Text style={[styles.tierHint, { color: theme.textSecondary }]}>
              {Math.max(0, pointsForNextTier - Math.round(currentTierPoints)).toLocaleString()} points to {TIER_LEVELS[nextTierIndex].name}
            </Text>
          </View>
        )}

        {/* Quick Stats from Dashboard */}
        {dashData && (
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 8 }}>
            <TouchableOpacity
              style={[styles.statCard, { backgroundColor: theme.card }]}
              onPress={() => router.push('/(tabs)/wallet')}
            >
              <MaterialCommunityIcons name="wallet" size={22} color={COLORS.primary} />
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text, marginTop: 4 }}>
                KES {(dashData.wallet?.balance || 0).toLocaleString()}
              </Text>
              <Text style={{ fontSize: 11, color: theme.textSecondary }}>Wallet</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.statCard, { backgroundColor: theme.card }]}
              onPress={() => router.push('/(tabs)/savings')}
            >
              <MaterialCommunityIcons name="piggy-bank" size={22} color="#F59E0B" />
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text, marginTop: 4 }}>
                KES {(dashData.savings?.total_saved || 0).toLocaleString()}
              </Text>
              <Text style={{ fontSize: 11, color: theme.textSecondary }}>{dashData.savings?.active_goals || 0} Goals</Text>
            </TouchableOpacity>
            <View style={[styles.statCard, { backgroundColor: theme.card }]}>
              <MaterialCommunityIcons name="bell-ring" size={22} color="#EF4444" />
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text, marginTop: 4 }}>
                {dashData.notifications?.unread_count || 0}
              </Text>
              <Text style={{ fontSize: 11, color: theme.textSecondary }}>Unread</Text>
            </View>
          </View>
        )}

        {/* Menu Sections */}
        {menuSections.map((section, sectionIndex) => (
          <View key={sectionIndex}>
            <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>{section.title}</Text>
            <View style={[styles.menuSection, { backgroundColor: theme.card }]}>
              {section.items.map((item, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.menuItem,
                    index !== section.items.length - 1 &&
                    [styles.menuItemBorder, { borderBottomColor: theme.border }],
                  ]}
                  onPress={item.onPress}
                  activeOpacity={0.6}
                >
                  <View style={styles.menuItemContent}>
                    <View style={[styles.menuIconWrap, { backgroundColor: `${theme.primary}10` }]}>
                      <MaterialCommunityIcons
                        name={item.icon}
                        size={20}
                        color={theme.primary}
                      />
                    </View>
                    <Text style={[styles.menuLabel, { color: theme.text }]}>{item.label}</Text>
                  </View>
                  <View style={styles.menuItemRight}>
                    {'badge' in item && item.badge !== undefined && Number(item.badge) > 0 && (
                      <View style={styles.menuBadge}>
                        <Text style={styles.menuBadgeText}>{item.badge}</Text>
                      </View>
                    )}
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={22}
                      color={theme.textSecondary}
                    />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}

        {/* Appearance */}
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>Appearance</Text>
        <View style={[styles.menuSection, { backgroundColor: theme.card }]}>
          <View style={styles.menuItem}>
            <View style={styles.menuItemContent}>
              <View style={[styles.menuIconWrap, { backgroundColor: `${theme.primary}10` }]}>
                <MaterialCommunityIcons
                  name={isDark ? 'weather-night' : 'white-balance-sunny'}
                  size={20}
                  color={theme.primary}
                />
              </View>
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
          style={[styles.logoutButton, { backgroundColor: `${theme.error}10`, borderColor: `${theme.error}20`, borderWidth: 1 }]}
          onPress={handleLogout}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons
            name="logout"
            size={20}
            color={theme.error}
          />
          <Text style={[styles.logoutText, { color: theme.error }]}>Logout</Text>
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={[styles.appVersion, { color: theme.textSecondary }]}>TravelSaver v2.0.0</Text>
        </View>
      </ScrollView>

      {/* Logout Confirmation Modal */}
      <Modal
        visible={showLogoutModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalIconWrap}>
              <MaterialCommunityIcons name="logout" size={28} color={COLORS.error} />
            </View>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Sign Out?</Text>
            <Text style={[styles.modalMessage, { color: theme.textSecondary }]}>
              Are you sure you want to sign out of your account?
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalCancelButton, { borderColor: theme.border }]}
                onPress={() => setShowLogoutModal(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.modalCancelText, { color: theme.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalLogoutButton]}
                onPress={confirmLogout}
                activeOpacity={0.7}
              >
                <Text style={styles.modalLogoutText}>Sign Out</Text>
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
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#92400E',
    flex: 1,
  },
  profileGradient: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 4,
    borderRadius: 16,
    padding: 2.5,
  },
  profileCard: {
    borderRadius: 14,
    padding: 20,
  },
  profileContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    fontSize: 26,
    fontWeight: '800',
  },
  tierBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2.5,
  },
  profileInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 2,
  },
  userEmail: {
    fontSize: 13,
    marginBottom: 8,
  },
  tierChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  tierName: {
    fontSize: 11,
    fontWeight: '700',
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
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 36,
  },
  tierSection: {
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 12,
    padding: 16,
    ...SHADOWS.small,
  },
  tierHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  tierHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    overflow: 'hidden',
  },
  tierProgressFill: {
    height: 8,
    borderRadius: 4,
  },
  tierHint: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 6,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginHorizontal: 20,
    marginTop: 16,
    marginBottom: 6,
  },
  menuSection: {
    marginVertical: 4,
    marginHorizontal: 16,
    borderRadius: 12,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuItemBorder: {
    borderBottomWidth: 1,
  },
  menuItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  menuItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  menuBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 22,
    alignItems: 'center',
  },
  menuBadgeText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '700',
  },
  logoutButton: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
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
  },
  appVersion: {
    fontSize: 12,
    fontWeight: '500',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  modalContent: {
    width: '100%',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${COLORS.error}12`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelButton: {
    borderWidth: 1.5,
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  modalLogoutButton: {
    backgroundColor: COLORS.error,
  },
  modalLogoutText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
});
