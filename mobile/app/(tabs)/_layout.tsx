import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useNotificationsStore } from '../../stores/notificationsStore';
import { useBookingsStore } from '../../stores/bookingsStore';
import { useTheme } from '../../contexts/ThemeContext';
import { COLORS } from '../../constants/colors';

function NotificationBellButton() {
  const router = useRouter();
  const unreadCount = useNotificationsStore((s) => s.unreadCount);
  const { theme } = useTheme();

  return (
    <TouchableOpacity
      onPress={() => router.push('/notifications')}
      style={styles.bellButton}
      activeOpacity={0.7}
    >
      <MaterialCommunityIcons name="bell-outline" size={24} color={theme.text} />
      {unreadCount > 0 && (
        <View style={[styles.badge, { borderColor: theme.surface }]}>
          <Text style={styles.badgeText}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

function WalletTabButton({ children, onPress, accessibilityState }: any) {
  const { theme } = useTheme();
  const focused = accessibilityState?.selected;
  const insets = useSafeAreaInsets();

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onPress?.();
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.8}
      style={[styles.walletTabButtonContainer, { marginBottom: insets.bottom > 0 ? 0 : 4 }]}
    >
      <View
        style={[
          styles.walletTabCircle,
          {
            backgroundColor: focused ? COLORS.primary : theme.primary,
            shadowColor: COLORS.primary,
          },
        ]}
      >
        <MaterialCommunityIcons name="wallet" size={28} color="#FFFFFF" />
      </View>
      <Text
        style={[
          styles.walletTabLabel,
          { color: focused ? theme.primary : theme.textSecondary },
        ]}
      >
        Wallet
      </Text>
    </TouchableOpacity>
  );
}

export default function TabsLayout() {
  const getUnreadCount = useNotificationsStore((s) => s.getUnreadCount);
  const bookings = useBookingsStore((s) => s.bookings);
  const activeBookingCount = bookings.filter(
    (b) => b.status === 'confirmed' || b.status === 'pending' || b.status === 'in_progress'
  ).length;
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  // Dynamically calculate tab bar dimensions based on device safe area
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 8 : 0);
  const TAB_BAR_CONTENT_HEIGHT = 56;
  const tabBarHeight = TAB_BAR_CONTENT_HEIGHT + bottomInset;

  // Poll unread count on mount and periodically
  useEffect(() => {
    getUnreadCount();
    const interval = setInterval(() => {
      getUnreadCount();
    }, 60000); // refresh every 60s
    return () => clearInterval(interval);
  }, [getUnreadCount]);

  const handleTabPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerRight: () => <NotificationBellButton />,
        headerStyle: {
          backgroundColor: theme.surface,
        },
        headerTitleStyle: {
          fontWeight: '700',
          fontSize: 18,
          color: theme.text,
        },
        headerShadowVisible: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopWidth: 0,
          height: tabBarHeight,
          paddingBottom: bottomInset,
          paddingTop: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -3 },
          shadowOpacity: 0.08,
          shadowRadius: 8,
          elevation: 10,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}
    >
      {/* Tab 1: Home */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons name={focused ? 'compass' : 'compass-outline'} size={size} color={color} />
          ),
          tabBarBadge: activeBookingCount > 0 ? activeBookingCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: COLORS.primary,
            fontSize: 10,
            fontWeight: '700',
            minWidth: 18,
            height: 18,
            lineHeight: 18,
          },
        }}
        listeners={{
          tabPress: handleTabPress,
        }}
      />

      {/* Tab 2: Explore (Destinations) */}
      <Tabs.Screen
        name="destinations"
        options={{
          title: 'Explore',
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons name={focused ? 'map-search' : 'map-search-outline'} size={size} color={color} />
          ),
        }}
        listeners={{
          tabPress: handleTabPress,
        }}
      />

      {/* Tab 3: Wallet (center, prominent) */}
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Wallet',
          tabBarButton: (props) => <WalletTabButton {...props} />,
        }}
      />

      {/* Tab 4: Savings */}
      <Tabs.Screen
        name="savings"
        options={{
          title: 'Savings',
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons name={focused ? 'piggy-bank' : 'piggy-bank-outline'} size={size} color={color} />
          ),
        }}
        listeners={{
          tabPress: handleTabPress,
        }}
      />

      {/* Tab 5: Profile */}
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons name={focused ? 'account-circle' : 'account-circle-outline'} size={size} color={color} />
          ),
        }}
        listeners={{
          tabPress: handleTabPress,
        }}
      />

      {/* Hidden tabs - accessible via navigation but not shown in tab bar */}
      <Tabs.Screen
        name="community"
        options={{
          title: 'Community',
          href: null,
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-group" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bellButton: {
    marginRight: 16,
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  walletTabButtonContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    top: -14,
    width: 64,
  },
  walletTabCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  walletTabLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 4,
  },
});
