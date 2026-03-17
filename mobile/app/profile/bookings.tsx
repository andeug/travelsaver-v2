import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const COLORS = { primary: '#0f766e', gray50: '#F9FAFB', gray100: '#F3F4F6', gray500: '#6B7280', gray700: '#374151', gray900: '#111827', white: '#fff' };

const mockBookings = [
  { id: '1', destination: 'Maasai Mara', date: 'Mar 15, 2026', status: 'Confirmed', amount: 'KES 45,000' },
  { id: '2', destination: 'Diani Beach', date: 'Apr 2, 2026', status: 'Pending', amount: 'KES 32,000' },
  { id: '3', destination: 'Mount Kenya', date: 'Feb 10, 2026', status: 'Completed', amount: 'KES 28,000' },
];

export default function BookingsScreen() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      {mockBookings.map((b) => (
        <View key={b.id} style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <MaterialCommunityIcons name="map-marker" size={20} color={COLORS.primary} />
            <Text style={styles.dest}>{b.destination}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={styles.meta}>{b.date}</Text>
            <Text style={[styles.meta, { color: b.status === 'Confirmed' ? '#10B981' : b.status === 'Pending' ? '#F59E0B' : COLORS.gray500 }]}>{b.status}</Text>
            <Text style={styles.amount}>{b.amount}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  card: { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: COLORS.gray100 },
  dest: { fontSize: 16, fontWeight: '700', color: COLORS.gray900, marginLeft: 8 },
  meta: { fontSize: 13, color: COLORS.gray500, fontWeight: '500' },
  amount: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
});
