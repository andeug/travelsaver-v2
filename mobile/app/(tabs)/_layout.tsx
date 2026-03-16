import React from 'react';
import { StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../constants/colors';

import HomeScreen from './index';
import DestinationsScreen from './destinations';
import SavingsScreen from './savings';
import WalletScreen from './wallet';
import ProfileScreen from './profile';

const Tab = createBottomTabNavigator();

export default function TabsLayout() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.gray400,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabBarLabel,
      }}
    >
      <Tab.Screen
        name="index"
        component={HomeScreen}
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="compass"
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="destinations"
        component={DestinationsScreen}
        options={{
          title: 'Destinations',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="map"
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="savings"
        component={SavingsScreen}
        options={{
          title: 'Savings',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="piggy-bank"
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="wallet"
        component={WalletScreen}
        options={{
          title: 'Wallet',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="wallet"
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="account"
              size={size}
              color={color}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: COLORS.white,
    borderTopColor: COLORS.gray100,
    borderTopWidth: 1,
    height: 60,
    paddingBottom: 8,
    paddingTop: 8,
  },
  tabBarLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
});
