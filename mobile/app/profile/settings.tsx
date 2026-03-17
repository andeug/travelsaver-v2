import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Switch, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const COLORS = { primary: '#0f766e', gray50: '#F9FAFB', gray100: '#F3F4F6', gray500: '#6B7280', gray700: '#374151', gray900: '#111827', white: '#fff' };

export default function SettingsScreen() {
  const [notifications, setNotifications] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [biometric, setBiometric] = useState(false);

  const toggleItems = [
    { label: 'Push Notifications', value: notifications, onToggle: setNotifications, icon: 'bell' },
    { label: 'Dark Mode', value: darkMode, onToggle: setDarkMode, icon: 'theme-light-dark' },
    { label: 'Biometric Login', value: biometric, onToggle: setBiometric, icon: 'fingerprint' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      {toggleItems.map((item) => (
        <View key={item.label} style={styles.row}>
          <MaterialCommunityIcons name={item.icon as any} size={22} color={COLORS.primary} />
          <Text style={styles.label}>{item.label}</Text>
          <Switch
            value={item.value}
            onValueChange={item.onToggle}
            trackColor={{ false: COLORS.gray100, true: `${COLORS.primary}40` }}
            thumbColor={item.value ? COLORS.primary : COLORS.gray500}
          />
        </View>
      ))}

      <View style={{ marginTop: 24 }}>
        <TouchableOpacity style={styles.row}>
          <MaterialCommunityIcons name="shield-lock" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Change Password</Text>
          <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.gray500} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.row}>
          <MaterialCommunityIcons name="file-document" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Terms of Service</Text>
          <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.gray500} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.row}>
          <MaterialCommunityIcons name="shield-check" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Privacy Policy</Text>
          <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.gray500} />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  row: { backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: COLORS.gray100 },
  label: { flex: 1, fontSize: 15, fontWeight: '600', color: COLORS.gray900, marginLeft: 12 },
});
