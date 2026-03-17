import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  SectionList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../constants/colors';
import { SupportService, ChatMessage, ChatSession } from '../services/support';
import { useAuth } from '../contexts/AuthContext';

type ScreenView = 'history' | 'chat';

export default function ChatScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [view, setView] = useState<ScreenView>('history');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);

  // Active chat state
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load user's sessions on mount
  const loadSessions = useCallback(async () => {
    try {
      const items = await SupportService.listMySessions();
      setSessions(items);
    } catch (e) {
      console.error('Failed to load sessions:', e);
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  // Poll messages when in chat view
  useEffect(() => {
    if (view !== 'chat' || !sessionId) return;

    const fetchMessages = async () => {
      try {
        const response = await SupportService.getChatMessages(sessionId);
        const msgs = response?.messages || response || [];
        setMessages(Array.isArray(msgs) ? msgs : []);
      } catch (error) {
        console.error('Failed to fetch messages:', error);
      }
    };

    fetchMessages();
    pollingRef.current = setInterval(fetchMessages, 3000);

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [view, sessionId]);

  // Auto-scroll
  useEffect(() => {
    if (messages && messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages?.length]);

  // Open an existing session
  const openSession = (session: ChatSession) => {
    setSessionId(session.id);
    setMessages([]);
    setView('chat');
  };

  // Start new chat — reuse active/waiting session if exists
  const startNewChat = async () => {
    const active = sessions.find(
      (s) => s.status === 'active' || s.status === 'waiting'
    );
    if (active) {
      openSession(active);
      return;
    }

    setConnecting(true);
    setView('chat');
    try {
      const session = await SupportService.createChatSession();
      setSessionId(session.id);
    } catch (error) {
      console.error('Failed to create session:', error);
      setView('history');
    } finally {
      setConnecting(false);
    }
  };

  const goBackFromChat = () => {
    if (pollingRef.current) clearInterval(pollingRef.current);
    setSessionId(null);
    setMessages([]);
    setView('history');
    loadSessions(); // refresh history
  };

  const handleSend = async () => {
    if (!inputText.trim() || !sessionId || sending) return;
    const content = inputText.trim();
    setInputText('');
    setSending(true);
    try {
      const sentMessage = await SupportService.sendChatMessage(sessionId, content);
      setMessages((prev) => [...(prev || []), sentMessage]);
    } catch (error) {
      console.error('Failed to send message:', error);
      setInputText(content);
    } finally {
      setSending(false);
    }
  };

  // ── Date helpers ──────────────────────────────────────────────
  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffDays = Math.floor(
      (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7)
      return date.toLocaleDateString([], { weekday: 'long' });
    return date.toLocaleDateString([], {
      day: 'numeric',
      month: 'short',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  };

  const formatSessionTime = (dateString?: string) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return `${formatDate(dateString)} at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  // Group messages by date for date separators
  const getMessagesWithSeparators = () => {
    if (!messages || messages.length === 0) return [];

    const items: (ChatMessage | { type: 'date'; label: string; key: string })[] = [];
    let lastDateKey = '';

    for (const msg of messages) {
      const dateKey = new Date(msg.created_at).toDateString();
      if (dateKey !== lastDateKey) {
        lastDateKey = dateKey;
        items.push({ type: 'date', label: formatDate(msg.created_at), key: `date-${dateKey}` });
      }
      items.push(msg);
    }
    return items;
  };

  // ── Session status helpers ────────────────────────────────────
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return COLORS.success;
      case 'waiting': return '#F59E0B';
      case 'closed': return COLORS.gray400;
      default: return COLORS.gray400;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'active': return 'Active';
      case 'waiting': return 'Waiting for agent';
      case 'closed': return 'Closed';
      default: return status;
    }
  };

  // ── Render message or date separator ──────────────────────────
  const renderItem = ({ item }: { item: any }) => {
    if (item.type === 'date') {
      return (
        <View style={styles.dateSeparator}>
          <View style={styles.dateLine} />
          <Text style={styles.dateLabel}>{item.label}</Text>
          <View style={styles.dateLine} />
        </View>
      );
    }

    const msg = item as ChatMessage;
    const isUser = msg.sender_id === user?.id;

    return (
      <View
        style={[
          styles.messageBubbleContainer,
          isUser ? styles.userBubbleContainer : styles.supportBubbleContainer,
        ]}
      >
        {!isUser && (
          <View style={styles.avatarContainer}>
            <MaterialCommunityIcons name="headset" size={16} color={COLORS.white} />
          </View>
        )}
        <View style={styles.bubbleWrapper}>
          {!isUser && (
            <Text style={styles.senderName}>
              {msg.sender_name || 'Support Agent'}
            </Text>
          )}
          <View
            style={[
              styles.messageBubble,
              isUser ? styles.userBubble : styles.supportBubble,
            ]}
          >
            <Text
              style={[
                styles.messageText,
                isUser ? styles.userMessageText : styles.supportMessageText,
              ]}
            >
              {msg.content}
            </Text>
          </View>
          <Text
            style={[
              styles.timestamp,
              isUser ? styles.userTimestamp : styles.supportTimestamp,
            ]}
          >
            {formatTime(msg.created_at)}
          </Text>
        </View>
      </View>
    );
  };

  // ── HISTORY VIEW ──────────────────────────────────────────────
  if (view === 'history') {
    const activeSessions = sessions.filter(
      (s) => s.status === 'active' || s.status === 'waiting'
    );
    const closedSessions = sessions.filter((s) => s.status === 'closed');

    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.primary} />
          </TouchableOpacity>
          <Text style={styles.title}>Support Chat</Text>
          <View style={{ width: 24 }} />
        </View>

        {loadingSessions ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <FlatList
            data={[]}
            renderItem={() => null}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <View style={{ paddingBottom: 100 }}>
                {/* New Chat Button */}
                <TouchableOpacity style={styles.newChatButton} onPress={startNewChat}>
                  <MaterialCommunityIcons name="chat-plus" size={24} color={COLORS.white} />
                  <Text style={styles.newChatText}>
                    {activeSessions.length > 0 ? 'Continue Chat' : 'Start New Chat'}
                  </Text>
                </TouchableOpacity>

                {/* Active / Waiting sessions */}
                {activeSessions.length > 0 && (
                  <View style={styles.sectionContainer}>
                    <Text style={styles.sectionTitle}>Active Conversations</Text>
                    {activeSessions.map((s) => (
                      <TouchableOpacity
                        key={s.id}
                        style={styles.sessionCard}
                        onPress={() => openSession(s)}
                      >
                        <View style={styles.sessionIconWrapper}>
                          <View style={[styles.sessionStatusDot, { backgroundColor: getStatusColor(s.status) }]} />
                          <MaterialCommunityIcons name="chat" size={24} color={COLORS.primary} />
                        </View>
                        <View style={styles.sessionInfo}>
                          <Text style={styles.sessionLabel}>{getStatusLabel(s.status)}</Text>
                          <Text style={styles.sessionTime}>
                            {formatSessionTime(s.created_at || (s as any).started_at)}
                          </Text>
                          {(s as any).message_count > 0 && (
                            <Text style={styles.sessionMsgCount}>
                              {(s as any).message_count} messages
                            </Text>
                          )}
                        </View>
                        <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.gray400} />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Closed sessions (history) */}
                {closedSessions.length > 0 && (
                  <View style={styles.sectionContainer}>
                    <Text style={styles.sectionTitle}>Chat History</Text>
                    {closedSessions.map((s) => (
                      <TouchableOpacity
                        key={s.id}
                        style={[styles.sessionCard, styles.sessionCardClosed]}
                        onPress={() => openSession(s)}
                      >
                        <View style={styles.sessionIconWrapper}>
                          <MaterialCommunityIcons name="chat-outline" size={24} color={COLORS.gray400} />
                        </View>
                        <View style={styles.sessionInfo}>
                          <Text style={[styles.sessionLabel, { color: COLORS.gray600 }]}>
                            {getStatusLabel(s.status)}
                          </Text>
                          <Text style={styles.sessionTime}>
                            {formatSessionTime(s.created_at || (s as any).started_at)}
                          </Text>
                          {(s as any).message_count > 0 && (
                            <Text style={styles.sessionMsgCount}>
                              {(s as any).message_count} messages
                            </Text>
                          )}
                        </View>
                        <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.gray300} />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Empty state */}
                {sessions.length === 0 && (
                  <View style={styles.emptyHistoryContainer}>
                    <MaterialCommunityIcons name="chat-outline" size={64} color={COLORS.gray300} />
                    <Text style={styles.emptyHistoryTitle}>No conversations yet</Text>
                    <Text style={styles.emptyHistorySubtext}>
                      Start a chat with our support team
                    </Text>
                  </View>
                )}
              </View>
            }
          />
        )}
      </SafeAreaView>
    );
  }

  // ── CHAT VIEW ─────────────────────────────────────────────────
  const currentSession = sessions.find((s) => s.id === sessionId);
  const isClosed = currentSession?.status === 'closed';
  const messagesWithDates = getMessagesWithSeparators();

  if (connecting) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBackFromChat}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.primary} />
          </TouchableOpacity>
          <Text style={styles.title}>Live Chat</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.connectingText}>Connecting...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={goBackFromChat}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.title}>Live Chat</Text>
          <View style={styles.onlineIndicator}>
            <View
              style={[
                styles.onlineDot,
                { backgroundColor: isClosed ? COLORS.gray400 : COLORS.success },
              ]}
            />
            <Text
              style={[
                styles.onlineText,
                { color: isClosed ? COLORS.gray400 : COLORS.success },
              ]}
            >
              {isClosed ? 'Session Closed' : 'Online'}
            </Text>
          </View>
        </View>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView
        style={styles.chatArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {/* Messages */}
        <FlatList
          ref={flatListRef}
          data={messagesWithDates}
          renderItem={renderItem}
          keyExtractor={(item: any) => item.key || item.id}
          contentContainerStyle={styles.messagesList}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="chat-outline" size={48} color={COLORS.gray300} />
              <Text style={styles.emptyText}>
                {isClosed
                  ? 'This conversation has ended'
                  : 'Start a conversation with our support team'}
              </Text>
            </View>
          }
        />

        {/* Input Bar — hidden for closed sessions */}
        {!isClosed && (
          <View style={styles.inputBar}>
            <TextInput
              style={styles.chatInput}
              placeholder="Type a message..."
              placeholderTextColor={COLORS.gray400}
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={500}
            />
            <TouchableOpacity
              style={[
                styles.sendButton,
                (!inputText.trim() || sending) && styles.sendButtonDisabled,
              ]}
              onPress={handleSend}
              disabled={!inputText.trim() || sending}
            >
              {sending ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <MaterialCommunityIcons name="send" size={20} color={COLORS.white} />
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Closed banner */}
        {isClosed && (
          <View style={styles.closedBanner}>
            <MaterialCommunityIcons name="check-circle" size={16} color={COLORS.gray500} />
            <Text style={styles.closedBannerText}>This conversation has been closed</Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  headerCenter: { alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.gray900 },
  onlineIndicator: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  onlineDot: { width: 8, height: 8, borderRadius: 4 },
  onlineText: { fontSize: 12, fontWeight: '500' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 },
  connectingText: { fontSize: 16, color: COLORS.gray600, fontWeight: '500' },

  // ── History view ──────────────────────────────────────────────
  newChatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 16,
  },
  newChatText: { fontSize: 16, fontWeight: '700', color: COLORS.white },
  sectionContainer: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.gray900, marginBottom: 12 },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.gray100,
  },
  sessionCardClosed: { opacity: 0.7 },
  sessionIconWrapper: { position: 'relative' },
  sessionStatusDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: COLORS.white,
    zIndex: 1,
  },
  sessionInfo: { flex: 1 },
  sessionLabel: { fontSize: 14, fontWeight: '700', color: COLORS.gray900 },
  sessionTime: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  sessionMsgCount: { fontSize: 11, color: COLORS.gray400, marginTop: 2 },
  emptyHistoryContainer: { alignItems: 'center', paddingTop: 80, gap: 8 },
  emptyHistoryTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray700 },
  emptyHistorySubtext: { fontSize: 14, color: COLORS.gray400 },

  // ── Chat view ─────────────────────────────────────────────────
  chatArea: { flex: 1 },
  messagesList: { padding: 16, flexGrow: 1 },

  // Date separator
  dateSeparator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
  },
  dateLine: { flex: 1, height: 1, backgroundColor: COLORS.gray200 },
  dateLabel: { fontSize: 12, fontWeight: '600', color: COLORS.gray500 },

  // Messages
  messageBubbleContainer: { flexDirection: 'row', marginBottom: 16, maxWidth: '80%' },
  userBubbleContainer: { alignSelf: 'flex-end' },
  supportBubbleContainer: { alignSelf: 'flex-start', gap: 8 },
  avatarContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.gray400,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  bubbleWrapper: { flexShrink: 1 },
  senderName: { fontSize: 12, fontWeight: '600', color: COLORS.gray500, marginBottom: 4 },
  messageBubble: { borderRadius: 12, padding: 12 },
  userBubble: { backgroundColor: COLORS.primary, borderBottomRightRadius: 4 },
  supportBubble: {
    backgroundColor: COLORS.white,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  messageText: { fontSize: 14, lineHeight: 20 },
  userMessageText: { color: COLORS.white },
  supportMessageText: { color: COLORS.gray900 },
  timestamp: { fontSize: 11, marginTop: 4 },
  userTimestamp: { color: COLORS.gray400, textAlign: 'right' },
  supportTimestamp: { color: COLORS.gray400, textAlign: 'left' },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 80,
    gap: 12,
  },
  emptyText: { fontSize: 14, color: COLORS.gray400, textAlign: 'center' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    gap: 12,
  },
  chatInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
    maxHeight: 100,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: { opacity: 0.5 },
  closedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    backgroundColor: COLORS.gray100,
  },
  closedBannerText: { fontSize: 13, color: COLORS.gray500, fontWeight: '500' },
});
