import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS, SHADOWS } from '../../constants/colors';
import { useTheme } from '../../contexts/ThemeContext';
import { BookingsService } from '../../services/bookings';

interface Participant {
  id: string;
  email: string;
  name?: string;
  status: 'invited' | 'joined' | 'declined';
  amount?: number;
}

const PARTICIPANT_STATUS_CONFIG: Record<string, { bg: string; text: string; icon: string; label: string }> = {
  invited: { bg: `${COLORS.warning}15`, text: COLORS.warning, icon: 'email-outline', label: 'Invited' },
  joined: { bg: `${COLORS.success}15`, text: COLORS.success, icon: 'check-circle-outline', label: 'Joined' },
  declined: { bg: `${COLORS.error}15`, text: COLORS.error, icon: 'close-circle-outline', label: 'Declined' },
};

export default function GroupBookingScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    destination_id: string;
    destination_name: string;
    check_in: string;
    check_out: string;
    guests: string;
    booking_type: string;
  }>();

  const [participants, setParticipants] = useState<Participant[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [splitType, setSplitType] = useState<'even' | 'custom'>('even');
  const [totalAmount] = useState(45000); // Placeholder total from booking
  const [loading, setLoading] = useState(false);
  const [inviteCode] = useState(() => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  });

  const addParticipant = useCallback(() => {
    const email = newEmail.trim().toLowerCase();
    if (!email) {
      Alert.alert('Error', 'Please enter an email address.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('Error', 'Please enter a valid email address.');
      return;
    }
    if (participants.some((p) => p.email === email)) {
      Alert.alert('Error', 'This person has already been invited.');
      return;
    }

    const newParticipant: Participant = {
      id: `p-${Date.now()}`,
      email,
      status: 'invited',
    };
    setParticipants((prev) => [...prev, newParticipant]);
    setNewEmail('');
  }, [newEmail, participants]);

  const removeParticipant = useCallback((id: string) => {
    setParticipants((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleShareInvite = async () => {
    try {
      await Share.share({
        message: `Join my group trip to ${params.destination_name || 'an amazing destination'}! Use invite code: ${inviteCode}\n\nDownload TravelSaver to join.`,
        title: 'Join My Group Trip',
      });
    } catch {
      // User cancelled share
    }
  };

  const getEvenSplitAmount = () => {
    const totalPeople = participants.length + 1; // +1 for organizer
    return Math.ceil(totalAmount / totalPeople);
  };

  const updateCustomAmount = (id: string, amount: string) => {
    const numAmount = parseFloat(amount) || 0;
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, amount: numAmount } : p))
    );
  };

  const handleCreateGroup = async () => {
    if (participants.length === 0) {
      Alert.alert('No Participants', 'Please add at least one participant to create a group booking.');
      return;
    }

    setLoading(true);
    try {
      const customAmounts: Record<string, number> = {};
      if (splitType === 'custom') {
        participants.forEach((p) => {
          if (p.amount) customAmounts[p.email] = p.amount;
        });
      }

      await BookingsService.createGroupBooking({
        destination_id: params.destination_id || '',
        check_in: params.check_in || '',
        check_out: params.check_out || '',
        guests: parseInt(params.guests || '1', 10),
        booking_type: params.booking_type || 'trip',
        participant_emails: participants.map((p) => p.email),
        split_type: splitType,
        custom_amounts: splitType === 'custom' ? customAmounts : undefined,
      });

      Alert.alert(
        'Group Booking Created!',
        'Invitations have been sent to all participants.',
        [
          {
            text: 'OK',
            onPress: () => router.back(),
          },
        ]
      );
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to create group booking.');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Group Booking</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Trip Info Card */}
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <View style={styles.tripInfoRow}>
            <View style={styles.tripInfoIcon}>
              <MaterialCommunityIcons name="map-marker" size={20} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.tripInfoTitle, { color: theme.text }]}>
                {params.destination_name || 'Select Destination'}
              </Text>
              <Text style={[styles.tripInfoMeta, { color: theme.textSecondary }]}>
                {formatDate(params.check_in)} - {formatDate(params.check_out)}
                {params.guests ? ` | ${params.guests} travelers` : ''}
              </Text>
            </View>
          </View>
        </View>

        {/* Invite Code Card */}
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Invite Code</Text>
          <View style={styles.inviteCodeContainer}>
            <Text style={styles.inviteCode}>{inviteCode}</Text>
          </View>
          <TouchableOpacity style={styles.shareInviteBtn} onPress={handleShareInvite}>
            <MaterialCommunityIcons name="share-variant" size={18} color={COLORS.primary} />
            <Text style={styles.shareInviteBtnText}>Share Invite Link</Text>
          </TouchableOpacity>
        </View>

        {/* Add Participants */}
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Add Participants</Text>
          <View style={styles.addRow}>
            <TextInput
              style={[styles.emailInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
              placeholder="Enter email address"
              placeholderTextColor={COLORS.gray400}
              value={newEmail}
              onChangeText={setNewEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={addParticipant}
            />
            <TouchableOpacity style={styles.addBtn} onPress={addParticipant}>
              <MaterialCommunityIcons name="plus" size={22} color={COLORS.white} />
            </TouchableOpacity>
          </View>

          {/* Participants List */}
          {participants.length === 0 ? (
            <View style={styles.emptyParticipants}>
              <MaterialCommunityIcons name="account-group-outline" size={40} color={COLORS.gray300} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                No participants added yet.{'\n'}Add friends by email to start a group trip.
              </Text>
            </View>
          ) : (
            <View style={styles.participantsList}>
              {participants.map((participant) => {
                const statusConfig = PARTICIPANT_STATUS_CONFIG[participant.status];
                return (
                  <View key={participant.id} style={[styles.participantRow, { borderBottomColor: theme.border }]}>
                    <View style={[styles.participantAvatar, { backgroundColor: `${COLORS.primary}15` }]}>
                      <MaterialCommunityIcons name="account" size={20} color={COLORS.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.participantEmail, { color: theme.text }]}>{participant.email}</Text>
                      <View style={[styles.statusChip, { backgroundColor: statusConfig.bg }]}>
                        <MaterialCommunityIcons name={statusConfig.icon as any} size={12} color={statusConfig.text} />
                        <Text style={[styles.statusChipText, { color: statusConfig.text }]}>{statusConfig.label}</Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      style={styles.removeBtn}
                      onPress={() => removeParticipant(participant.id)}
                    >
                      <MaterialCommunityIcons name="close" size={18} color={COLORS.gray400} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Split Payment */}
        {participants.length > 0 && (
          <View style={[styles.card, { backgroundColor: theme.card }]}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Split Payment</Text>

            <View style={styles.splitToggle}>
              <TouchableOpacity
                style={[styles.splitOption, splitType === 'even' && styles.splitOptionActive]}
                onPress={() => setSplitType('even')}
              >
                <MaterialCommunityIcons
                  name="scale-balance"
                  size={18}
                  color={splitType === 'even' ? COLORS.white : COLORS.gray600}
                />
                <Text style={[styles.splitOptionText, splitType === 'even' && styles.splitOptionTextActive]}>
                  Even Split
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.splitOption, splitType === 'custom' && styles.splitOptionActive]}
                onPress={() => setSplitType('custom')}
              >
                <MaterialCommunityIcons
                  name="tune-variant"
                  size={18}
                  color={splitType === 'custom' ? COLORS.white : COLORS.gray600}
                />
                <Text style={[styles.splitOptionText, splitType === 'custom' && styles.splitOptionTextActive]}>
                  Custom
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.splitSummary}>
              <View style={[styles.splitRow, { borderBottomColor: theme.border }]}>
                <Text style={[styles.splitLabel, { color: theme.textSecondary }]}>Total Amount</Text>
                <Text style={[styles.splitAmount, { color: theme.text }]}>KES {totalAmount.toLocaleString()}</Text>
              </View>
              <View style={[styles.splitRow, { borderBottomColor: theme.border }]}>
                <Text style={[styles.splitLabel, { color: theme.textSecondary }]}>Your Share (Organizer)</Text>
                <Text style={[styles.splitAmount, { color: COLORS.primary }]}>
                  KES {splitType === 'even' ? getEvenSplitAmount().toLocaleString() : '---'}
                </Text>
              </View>

              {participants.map((p) => (
                <View key={p.id} style={[styles.splitRow, { borderBottomColor: theme.border }]}>
                  <Text style={[styles.splitLabel, { color: theme.textSecondary }]} numberOfLines={1}>
                    {p.email}
                  </Text>
                  {splitType === 'even' ? (
                    <Text style={[styles.splitAmount, { color: theme.text }]}>
                      KES {getEvenSplitAmount().toLocaleString()}
                    </Text>
                  ) : (
                    <TextInput
                      style={[styles.customAmountInput, { color: theme.text, borderColor: theme.border }]}
                      placeholder="0"
                      placeholderTextColor={COLORS.gray400}
                      keyboardType="numeric"
                      value={p.amount ? String(p.amount) : ''}
                      onChangeText={(val) => updateCustomAmount(p.id, val)}
                    />
                  )}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Group Chat Link */}
        <TouchableOpacity
          style={[styles.chatLink, { backgroundColor: theme.card }]}
          onPress={() => router.push('/chat')}
        >
          <View style={styles.chatLinkIcon}>
            <MaterialCommunityIcons name="chat-outline" size={22} color={COLORS.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.chatLinkTitle, { color: theme.text }]}>Group Chat</Text>
            <Text style={[styles.chatLinkSub, { color: theme.textSecondary }]}>
              Coordinate with your group members
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.gray400} />
        </TouchableOpacity>
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.createButton, loading && styles.createButtonDisabled]}
          onPress={handleCreateGroup}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color={COLORS.white} />
          ) : (
            <>
              <MaterialCommunityIcons name="account-group" size={20} color={COLORS.white} />
              <Text style={styles.createButtonText}>Create Group Booking</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.gray50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  scrollContent: {
    padding: 16,
    paddingBottom: 120,
  },

  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    ...SHADOWS.small,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },

  tripInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tripInfoIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  tripInfoTitle: { fontSize: 16, fontWeight: '700' },
  tripInfoMeta: { fontSize: 13, marginTop: 2 },

  inviteCodeContainer: {
    alignItems: 'center',
    paddingVertical: 16,
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: COLORS.gray50,
    borderWidth: 2,
    borderColor: COLORS.gray100,
    borderStyle: 'dashed',
  },
  inviteCode: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 4,
  },
  shareInviteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: `${COLORS.primary}10`,
  },
  shareInviteBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.primary },

  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  emailInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },

  emptyParticipants: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 18,
  },

  participantsList: {
    gap: 0,
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  participantAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  participantEmail: { fontSize: 14, fontWeight: '600' },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  statusChipText: { fontSize: 11, fontWeight: '600' },
  removeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },

  splitToggle: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  splitOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.gray100,
  },
  splitOptionActive: {
    backgroundColor: COLORS.primary,
  },
  splitOptionText: { fontSize: 13, fontWeight: '600', color: COLORS.gray600 },
  splitOptionTextActive: { color: COLORS.white },

  splitSummary: {
    gap: 0,
  },
  splitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  splitLabel: { fontSize: 13, flex: 1, marginRight: 8 },
  splitAmount: { fontSize: 14, fontWeight: '700' },
  customAmountInput: {
    width: 100,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
  },

  chatLink: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 16,
    gap: 12,
    ...SHADOWS.small,
  },
  chatLinkIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${COLORS.primary}10`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatLinkTitle: { fontSize: 15, fontWeight: '700' },
  chatLinkSub: { fontSize: 12, marginTop: 2 },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    borderTopWidth: 1,
    ...SHADOWS.medium,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
  },
  createButtonDisabled: { opacity: 0.7 },
  createButtonText: { fontSize: 16, fontWeight: '700', color: COLORS.white },
});
