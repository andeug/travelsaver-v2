import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS } from '../constants/colors';
import { useTheme } from '../contexts/ThemeContext';
import { useRefreshControl } from '../hooks/useRefreshControl';
import {
  BuddiesService,
  BuddyRequest,
  BuddyMatch,
} from '../services/buddies';

type TabKey = 'discover' | 'my-buddies';

export default function BuddiesScreen() {
  const { theme, isDark } = useTheme();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<TabKey>('discover');
  const [buddyRequests, setBuddyRequests] = useState<BuddyRequest[]>([]);
  const [myBuddies, setMyBuddies] = useState<BuddyMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create request modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [requestDescription, setRequestDescription] = useState('');
  const [requestInterests, setRequestInterests] = useState('');
  const [requestMaxGroup, setRequestMaxGroup] = useState('4');
  const [creating, setCreating] = useState(false);

  // Connecting states
  const [connectingIds, setConnectingIds] = useState<Set<string>>(new Set());

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const [requests, matches] = await Promise.all([
        BuddiesService.findBuddies().catch(() => [] as BuddyRequest[]),
        BuddiesService.getMyBuddies().catch(() => [] as BuddyMatch[]),
      ]);
      setBuddyRequests(requests);
      setMyBuddies(matches);
    } catch (e: any) {
      setError(e.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const { refreshControlProps } = useRefreshControl(fetchData);

  const handleConnect = async (requestItem: BuddyRequest) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const id = requestItem.id;
    setConnectingIds((prev) => new Set(prev).add(id));
    try {
      await BuddiesService.sendRequest({
        destination_id: requestItem.destination_id,
        description: `Interested in connecting for travel`,
      });
      Alert.alert('Request Sent', 'Your buddy request has been sent!');
      fetchData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to connect');
    } finally {
      setConnectingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleAccept = async (matchId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await BuddiesService.acceptRequest(matchId);
      Alert.alert('Accepted', 'Buddy connection accepted!');
      fetchData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to accept');
    }
  };

  const handleCreateRequest = async () => {
    if (!requestDescription.trim()) {
      Alert.alert('Error', 'Please add a description');
      return;
    }
    setCreating(true);
    try {
      await BuddiesService.sendRequest({
        description: requestDescription.trim(),
        interests: requestInterests.trim() || undefined,
        max_group: parseInt(requestMaxGroup, 10) || 4,
      });
      Alert.alert('Success', 'Buddy request created!');
      setRequestDescription('');
      setRequestInterests('');
      setRequestMaxGroup('4');
      setShowCreateModal(false);
      fetchData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to create request');
    } finally {
      setCreating(false);
    }
  };

  const getCompatibilityColor = (score: number): string => {
    if (score >= 80) return COLORS.success;
    if (score >= 50) return COLORS.accent;
    return COLORS.error;
  };

  const renderBuddyRequestCard = (item: BuddyRequest) => (
    <View key={item.id} style={[styles.buddyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.buddyCardHeader}>
        <View style={[styles.avatarCircle, { backgroundColor: `${theme.primary}20` }]}>
          <MaterialCommunityIcons name="account" size={28} color={theme.primary} />
        </View>
        <View style={styles.buddyInfo}>
          <Text style={[styles.buddyName, { color: theme.text }]}>
            Traveler
          </Text>
          {item.destination_id && (
            <View style={styles.buddyMetaRow}>
              <MaterialCommunityIcons name="map-marker" size={14} color={theme.primary} />
              <Text style={[styles.buddyMeta, { color: theme.textSecondary }]}>
                Destination match
              </Text>
            </View>
          )}
          {item.interests && (
            <View style={styles.buddyMetaRow}>
              <MaterialCommunityIcons name="heart-outline" size={14} color={theme.textSecondary} />
              <Text style={[styles.buddyMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                {item.interests}
              </Text>
            </View>
          )}
        </View>
      </View>

      {item.description && (
        <Text style={[styles.buddyDescription, { color: theme.textSecondary }]} numberOfLines={2}>
          {item.description}
        </Text>
      )}

      <View style={styles.buddyCardFooter}>
        <View style={styles.buddyTags}>
          {(item.budget_max ?? 0) > 0 && (
            <View style={[styles.tagChip, { backgroundColor: isDark ? theme.background : COLORS.gray100 }]}>
              <Text style={[styles.tagText, { color: theme.textSecondary }]}>
                Budget: ${item.budget_min ?? 0}-${item.budget_max ?? 0}
              </Text>
            </View>
          )}
          <View style={[styles.tagChip, { backgroundColor: isDark ? theme.background : COLORS.gray100 }]}>
            <Text style={[styles.tagText, { color: theme.textSecondary }]}>
              Group: {item.max_group}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.connectButton, connectingIds.has(item.id) && { opacity: 0.6 }]}
          onPress={() => handleConnect(item)}
          disabled={connectingIds.has(item.id)}
          activeOpacity={0.7}
        >
          {connectingIds.has(item.id) ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <MaterialCommunityIcons name="account-plus" size={16} color="#FFFFFF" />
              <Text style={styles.connectButtonText}>Connect</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderMyBuddyCard = (match: BuddyMatch) => (
    <View key={match.id} style={[styles.buddyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.buddyCardHeader}>
        <View style={[styles.avatarCircle, { backgroundColor: `${COLORS.success}20` }]}>
          <MaterialCommunityIcons name="account-check" size={28} color={COLORS.success} />
        </View>
        <View style={styles.buddyInfo}>
          <Text style={[styles.buddyName, { color: theme.text }]}>
            {match.user_name || 'Travel Buddy'}
          </Text>
          {match.destination_name && (
            <View style={styles.buddyMetaRow}>
              <MaterialCommunityIcons name="map-marker" size={14} color={theme.primary} />
              <Text style={[styles.buddyMeta, { color: theme.textSecondary }]}>
                {match.destination_name}
              </Text>
            </View>
          )}
          {match.travel_dates && (
            <View style={styles.buddyMetaRow}>
              <MaterialCommunityIcons name="calendar" size={14} color={theme.textSecondary} />
              <Text style={[styles.buddyMeta, { color: theme.textSecondary }]}>
                {match.travel_dates}
              </Text>
            </View>
          )}
        </View>

        {/* Compatibility Score */}
        <View style={styles.scoreContainer}>
          <Text style={[styles.scoreValue, { color: getCompatibilityColor(match.match_score ?? 0) }]}>
            {Math.round(match.match_score ?? 0)}%
          </Text>
          <Text style={[styles.scoreLabel, { color: theme.textSecondary }]}>Match</Text>
        </View>
      </View>

      <View style={styles.buddyCardFooter}>
        <View style={[
          styles.statusBadge,
          {
            backgroundColor: match.status === 'accepted' ? `${COLORS.success}15` : `${COLORS.accent}15`,
          },
        ]}>
          <Text style={[
            styles.statusText,
            { color: match.status === 'accepted' ? COLORS.success : COLORS.accent },
          ]}>
            {match.status === 'accepted' ? 'Connected' : (match.status ?? 'pending').charAt(0).toUpperCase() + (match.status ?? 'pending').slice(1)}
          </Text>
        </View>

        <View style={styles.actionButtons}>
          {match.status === 'pending' && (
            <TouchableOpacity
              style={[styles.connectButton, { marginRight: 8 }]}
              onPress={() => handleAccept(match.id)}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons name="check" size={16} color="#FFFFFF" />
              <Text style={styles.connectButtonText}>Accept</Text>
            </TouchableOpacity>
          )}
          {match.status === 'accepted' && (
            <TouchableOpacity
              style={[styles.chatButton, { borderColor: theme.primary }]}
              onPress={() => router.push('/chat')}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons name="chat-outline" size={16} color={theme.primary} />
              <Text style={[styles.chatButtonText, { color: theme.primary }]}>Chat</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.centered, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Travel Buddies</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Tabs */}
      <View style={[styles.tabsRow, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'discover' && styles.tabActive]}
          onPress={() => setActiveTab('discover')}
        >
          <MaterialCommunityIcons
            name="account-search"
            size={18}
            color={activeTab === 'discover' ? COLORS.primary : theme.textSecondary}
          />
          <Text style={[
            styles.tabText,
            { color: activeTab === 'discover' ? COLORS.primary : theme.textSecondary },
          ]}>
            Discover
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'my-buddies' && styles.tabActive]}
          onPress={() => setActiveTab('my-buddies')}
        >
          <MaterialCommunityIcons
            name="account-group"
            size={18}
            color={activeTab === 'my-buddies' ? COLORS.primary : theme.textSecondary}
          />
          <Text style={[
            styles.tabText,
            { color: activeTab === 'my-buddies' ? COLORS.primary : theme.textSecondary },
          ]}>
            My Buddies ({myBuddies.length})
          </Text>
        </TouchableOpacity>
      </View>

      {error ? (
        <View style={[styles.centered, { flex: 1 }]}>
          <MaterialCommunityIcons name="alert-circle-outline" size={48} color={COLORS.error} />
          <Text style={[styles.errorText, { color: theme.textSecondary }]}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchData}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl {...refreshControlProps} />}
        >
          {activeTab === 'discover' ? (
            <>
              {buddyRequests.length === 0 ? (
                <View style={styles.emptyState}>
                  <MaterialCommunityIcons name="account-search-outline" size={48} color={theme.textSecondary} />
                  <Text style={[styles.emptyTitle, { color: theme.textSecondary }]}>
                    No buddy requests yet
                  </Text>
                  <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                    Create a request to find travel buddies!
                  </Text>
                </View>
              ) : (
                buddyRequests.map(renderBuddyRequestCard)
              )}
            </>
          ) : (
            <>
              {myBuddies.length === 0 ? (
                <View style={styles.emptyState}>
                  <MaterialCommunityIcons name="account-group-outline" size={48} color={theme.textSecondary} />
                  <Text style={[styles.emptyTitle, { color: theme.textSecondary }]}>
                    No connections yet
                  </Text>
                  <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                    Connect with travelers going to the same destinations.
                  </Text>
                </View>
              ) : (
                myBuddies.map(renderMyBuddyCard)
              )}
            </>
          )}
          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {/* FAB - Create Buddy Request */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowCreateModal(true)}
        activeOpacity={0.8}
      >
        <MaterialCommunityIcons name="plus" size={28} color="#FFFFFF" />
      </TouchableOpacity>

      {/* Create Request Modal */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowCreateModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, { backgroundColor: theme.surface }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowCreateModal(false)}>
                <MaterialCommunityIcons name="close" size={24} color={theme.textSecondary} />
              </TouchableOpacity>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Find Travel Buddies</Text>
              <View style={{ width: 24 }} />
            </View>

            <View style={styles.modalForm}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea, { borderColor: theme.border, color: theme.text, backgroundColor: isDark ? theme.background : COLORS.gray50 }]}
                placeholder="Describe your travel plans and what you're looking for..."
                placeholderTextColor={theme.textSecondary}
                value={requestDescription}
                onChangeText={setRequestDescription}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                maxLength={500}
              />

              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Interests (optional)</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: isDark ? theme.background : COLORS.gray50 }]}
                placeholder="e.g. hiking, photography, food..."
                placeholderTextColor={theme.textSecondary}
                value={requestInterests}
                onChangeText={setRequestInterests}
                maxLength={200}
              />

              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Max Group Size</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: isDark ? theme.background : COLORS.gray50 }]}
                placeholder="4"
                placeholderTextColor={theme.textSecondary}
                value={requestMaxGroup}
                onChangeText={setRequestMaxGroup}
                keyboardType="number-pad"
                maxLength={2}
              />

              <TouchableOpacity
                style={[styles.submitButton, !requestDescription.trim() && styles.submitButtonDisabled]}
                onPress={handleCreateRequest}
                disabled={creating || !requestDescription.trim()}
              >
                {creating ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitButtonText}>Create Request</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '700' },

  // Tabs
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 6,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: COLORS.primary,
  },
  tabText: { fontSize: 14, fontWeight: '600' },

  // Buddy Card
  buddyCard: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
  },
  buddyCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  buddyInfo: { flex: 1 },
  buddyName: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  buddyMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  buddyMeta: { fontSize: 12, fontWeight: '500' },
  buddyDescription: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },
  buddyCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  buddyTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
  tagChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  tagText: { fontSize: 11, fontWeight: '500' },

  // Score
  scoreContainer: { alignItems: 'center', marginLeft: 12 },
  scoreValue: { fontSize: 18, fontWeight: '700' },
  scoreLabel: { fontSize: 10, fontWeight: '600', marginTop: 2 },

  // Status badge
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: { fontSize: 11, fontWeight: '700' },

  // Buttons
  connectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  connectButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
  },
  chatButtonText: { fontSize: 13, fontWeight: '700' },
  actionButtons: { flexDirection: 'row', alignItems: 'center' },

  // FAB
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.large,
  },

  // Empty / Error
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: 16, fontWeight: '600', marginTop: 16 },
  emptySubtitle: { fontSize: 13, marginTop: 4, textAlign: 'center', paddingHorizontal: 40 },
  errorText: { fontSize: 15, marginTop: 12, textAlign: 'center' },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
  },
  retryText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalForm: { paddingHorizontal: 20 },
  inputLabel: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: 16,
  },
  textArea: { height: 100, textAlignVertical: 'top' },
  submitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonDisabled: { opacity: 0.5 },
  submitButtonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});
