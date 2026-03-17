import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const COLORS = { primary: '#0f766e', accent: '#F59E0B', gray50: '#F9FAFB', gray100: '#F3F4F6', gray500: '#6B7280', gray900: '#111827', white: '#fff' };

const rewards = [
  { id: '1', name: '10% Off Next Booking', points: 500, icon: 'tag' },
  { id: '2', name: 'Free Airport Transfer', points: 1000, icon: 'car' },
  { id: '3', name: 'Room Upgrade', points: 2000, icon: 'arrow-up-bold' },
  { id: '4', name: 'Free Night Stay', points: 5000, icon: 'bed' },
];

export default function RewardsScreen() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <View style={styles.pointsCard}>
        <MaterialCommunityIcons name="crown" size={28} color={COLORS.accent} />
        <Text style={styles.pointsLabel}>Your Points</Text>
        <Text style={styles.pointsValue}>3,500</Text>
      </View>
      {rewards.map((r) => (
        <View key={r.id} style={styles.card}>
          <MaterialCommunityIcons name={r.icon as any} size={24} color={COLORS.primary} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.rewardName}>{r.name}</Text>
            <Text style={styles.rewardPoints}>{r.points} points</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  pointsCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 24, alignItems: 'center', marginBottom: 20, borderWidth: 1, borderColor: COLORS.gray100 },
  pointsLabel: { fontSize: 14, color: COLORS.gray500, marginTop: 8 },
  pointsValue: { fontSize: 36, fontWeight: '700', color: COLORS.primary, marginTop: 4 },
  card: { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, marginBottom: 10, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: COLORS.gray100 },
  rewardName: { fontSize: 15, fontWeight: '600', color: COLORS.gray900 },
  rewardPoints: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
});
