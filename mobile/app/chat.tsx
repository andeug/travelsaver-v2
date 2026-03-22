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
  Image,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { COLORS } from '../constants/colors';
import { getWsBaseUrl, API_CONFIG } from '../constants/config';
import { SupportService, ChatMessage, ChatSession } from '../services/support';
import { WSManager } from '../services/websocket';
import { StorageService } from '../services/storage';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { encryptMessage, decryptMessage, isEncryptionAvailable } from '../services/encryption';

// ── Types ────────────────────────────────────────────────────────

type ScreenView = 'history' | 'chat';
type ConnectionStatus = 'connected' | 'reconnecting' | 'offline' | 'connecting';
type DeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read';

interface ExtendedChatMessage extends ChatMessage {
  delivery_status?: DeliveryStatus;
  image_url?: string;
  local_id?: string;
}

interface DateSeparator {
  type: 'date';
  label: string;
  key: string;
}

type ListItem = ExtendedChatMessage | DateSeparator;

interface SessionRating {
  rating: number;
  comment: string;
}

// ── Component ────────────────────────────────────────────────────

export default function ChatScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { user } = useAuth();

  const [view, setView] = useState<ScreenView>('history');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);

  // Active chat state
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ExtendedChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('offline');
  const [agentTyping, setAgentTyping] = useState(false);
  const [useWebSocket, setUseWebSocket] = useState(true);

  const [showChatEmoji, setShowChatEmoji] = useState(false);

  // Rating modal
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [sessionRating, setSessionRating] = useState<SessionRating>({ rating: 0, comment: '' });

  const [encryptionActive, setEncryptionActive] = useState(false);

  const flatListRef = useRef<FlatList>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wsRef = useRef<WSManager | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isUserTypingRef = useRef(false);
  const localIdCounterRef = useRef(0);

  // ── Load sessions ─────────────────────────────────────────────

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

  // ── WebSocket connection ──────────────────────────────────────

  const connectWebSocket = useCallback(async (sid: string) => {
    const token = await StorageService.getSecure('auth_token');
    if (!token) {
      console.warn('No auth token for WebSocket');
      setUseWebSocket(false);
      return;
    }

    const wsBaseUrl = getWsBaseUrl();
    const wsUrl = `${wsBaseUrl}/ws/chat/${sid}`;

    const ws = new WSManager({
      url: wsUrl,
      token,
      autoReconnect: true,
      maxReconnectAttempts: 10,
      baseReconnectDelay: 1000,
      maxReconnectDelay: 30000,
      pingInterval: 25000,
    });

    ws.on('open', () => {
      setConnectionStatus('connected');
    });

    ws.on('message', async (event) => {
      const data = event.data;
      if (!data) return;

      // New message from server
      if (data.type === 'message' || data.id) {
        // Decrypt content if it was encrypted
        let messageContent = data.content || '';
        if (data.encrypted && messageContent) {
          try {
            messageContent = await decryptMessage(messageContent, sid);
          } catch (err) {
            console.warn('[Chat] Failed to decrypt message:', err);
          }
        }

        const newMsg: ExtendedChatMessage = {
          id: data.id || data.message_id,
          session_id: sid,
          sender_id: data.sender_id || '',
          sender: data.sender,
          sender_name: data.sender_name,
          content: messageContent,
          message_type: data.message_type,
          created_at: data.created_at || new Date().toISOString(),
          delivery_status: 'delivered',
          image_url: data.image_url,
        };

        setMessages((prev) => {
          // Deduplicate: if message with this id already exists, skip
          if (prev.some((m) => m.id === newMsg.id)) return prev;
          // Replace local optimistic message if local_id matches
          if (data.local_id) {
            return prev.map((m) =>
              m.local_id === data.local_id ? { ...newMsg, delivery_status: 'delivered' } : m
            );
          }
          return [...prev, newMsg];
        });

        // Haptic feedback for incoming messages (not our own)
        if (newMsg.sender_id !== user?.id) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }

        // Scroll to bottom
        setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }

      // Session closed by agent
      if (data.type === 'session_closed') {
        setShowRatingModal(true);
        loadSessions();
      }
    });

    ws.on('typing', (event) => {
      const data = event.data;
      if (data?.sender_id !== user?.id) {
        if (data?.type === 'typing_stop') {
          setAgentTyping(false);
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        } else {
          // typing_start or generic typing
          setAgentTyping(true);
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = setTimeout(() => setAgentTyping(false), 5000);
        }
      }
    });

    ws.on('delivery_status', (event) => {
      const data = event.data;

      // Handle message_ack from server (confirms message was received)
      if (data?.type === 'message_ack' && data?.local_id) {
        setMessages((prev) =>
          prev.map((m) =>
            m.local_id === data.local_id
              ? { ...m, id: data.message_id || m.id, delivery_status: 'sent' }
              : m
          )
        );
        return;
      }

      // Handle explicit delivery status updates
      if (data?.message_id && data?.status) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === data.message_id ? { ...m, delivery_status: data.status } : m
          )
        );
      }
    });

    ws.on('reconnecting', (event) => {
      setConnectionStatus('reconnecting');
    });

    ws.on('reconnected', () => {
      setConnectionStatus('connected');
      // Re-fetch messages to fill any gap
      SupportService.getChatMessages(sid)
        .then((response) => {
          const msgs = response?.messages || response || [];
          if (Array.isArray(msgs)) {
            setMessages(msgs.map((m: any) => ({ ...m, delivery_status: 'delivered' })));
          }
        })
        .catch(() => {});
    });

    ws.on('close', (event) => {
      const data = event.data as { code?: number; reason?: string } | undefined;
      if (data?.reason === 'Max reconnect attempts reached') {
        // Fall back to polling
        console.warn('WebSocket failed, falling back to polling');
        setUseWebSocket(false);
        setConnectionStatus('offline');
      }
    });

    ws.on('error', () => {
      // Error handling happens via close + reconnect
    });

    ws.connect();
    wsRef.current = ws;
    setConnectionStatus('connecting');
  }, [user?.id, loadSessions]);

  // ── Polling fallback ──────────────────────────────────────────

  useEffect(() => {
    if (view !== 'chat' || !sessionId || useWebSocket) return;

    const fetchMessages = async () => {
      try {
        const response = await SupportService.getChatMessages(sessionId);
        const msgs = response?.messages || response || [];
        if (Array.isArray(msgs)) {
          setMessages(msgs.map((m: any) => ({ ...m, delivery_status: 'delivered' })));
        }
      } catch (error) {
        console.error('Failed to fetch messages:', error);
      }
    };

    fetchMessages();
    pollingRef.current = setInterval(fetchMessages, 3000);
    setConnectionStatus('connected');

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [view, sessionId, useWebSocket]);

  // ── Cleanup on unmount or view change ─────────────────────────

  useEffect(() => {
    return () => {
      wsRef.current?.disconnect();
      wsRef.current = null;
      if (pollingRef.current) clearInterval(pollingRef.current);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (userTypingTimeoutRef.current) clearTimeout(userTypingTimeoutRef.current);
    };
  }, []);

  // ── Auto-scroll on new messages ───────────────────────────────

  useEffect(() => {
    if (messages && messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages?.length]);

  // ── Session actions ───────────────────────────────────────────

  const openSession = async (session: ChatSession) => {
    setSessionId(session.id);
    setMessages([]);
    setView('chat');
    setUseWebSocket(true);
    setConnectionStatus('connecting');

    // Load existing messages first
    try {
      const response = await SupportService.getChatMessages(session.id);
      const msgs = response?.messages || response || [];
      if (Array.isArray(msgs)) {
        setMessages(msgs.map((m: any) => ({ ...m, delivery_status: 'delivered' })));
      }
    } catch (e) {
      console.error('Failed to load messages:', e);
    }

    // Initialize encryption
    setEncryptionActive(false); // Disabled: admin portal cannot decrypt E2E messages

    // Connect WebSocket
    if (session.status !== 'closed') {
      connectWebSocket(session.id);
    } else {
      setConnectionStatus('offline');
    }
  };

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
      setEncryptionActive(false); // Disabled: admin portal cannot decrypt E2E messages
      connectWebSocket(session.id);
    } catch (error) {
      console.error('Failed to create session:', error);
      setView('history');
    } finally {
      setConnecting(false);
    }
  };

  const goBackFromChat = () => {
    wsRef.current?.disconnect();
    wsRef.current = null;
    if (pollingRef.current) clearInterval(pollingRef.current);
    setSessionId(null);
    setMessages([]);
    setAgentTyping(false);
    setConnectionStatus('offline');
    setView('history');
    loadSessions();
  };

  // ── Typing indicators ────────────────────────────────────────

  const sendTypingStart = useCallback(() => {
    if (useWebSocket && wsRef.current?.isConnected && !isUserTypingRef.current) {
      isUserTypingRef.current = true;
      wsRef.current.send({ type: 'typing_start' });
    }
  }, [useWebSocket]);

  const sendTypingStop = useCallback(() => {
    if (useWebSocket && wsRef.current?.isConnected && isUserTypingRef.current) {
      isUserTypingRef.current = false;
      wsRef.current.send({ type: 'typing_stop' });
    }
  }, [useWebSocket]);

  const handleTextChange = useCallback((text: string) => {
    setInputText(text);

    if (text.trim().length > 0) {
      sendTypingStart();
      // Reset the typing stop timer
      if (userTypingTimeoutRef.current) clearTimeout(userTypingTimeoutRef.current);
      userTypingTimeoutRef.current = setTimeout(() => {
        sendTypingStop();
      }, 2000);
    } else {
      sendTypingStop();
      if (userTypingTimeoutRef.current) clearTimeout(userTypingTimeoutRef.current);
    }
  }, [sendTypingStart, sendTypingStop]);

  // ── Send message ──────────────────────────────────────────────

  const handleSend = async () => {
    if (!inputText.trim() || !sessionId || sending) return;
    const content = inputText.trim();
    setInputText('');
    sendTypingStop();
    setSending(true);

    const localId = `local_${Date.now()}_${++localIdCounterRef.current}`;

    // Encrypt content if encryption is active
    let wireContent = content;
    let isEncrypted = false;
    if (encryptionActive && sessionId) {
      try {
        wireContent = await encryptMessage(content, sessionId);
        isEncrypted = true;
      } catch (err) {
        console.warn('[Chat] Encryption failed, sending plaintext:', err);
      }
    }

    // Optimistic update (show plaintext locally)
    const optimisticMsg: ExtendedChatMessage = {
      id: localId,
      session_id: sessionId,
      sender_id: user?.id || '',
      sender: 'user',
      sender_name: user?.name,
      content,
      created_at: new Date().toISOString(),
      delivery_status: 'sending',
      local_id: localId,
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    // Always persist via HTTP API to guarantee storage
    try {
      const sentMessage = await SupportService.sendChatMessage(sessionId, wireContent);
      setMessages((prev) =>
        prev.map((m) =>
          m.local_id === localId
            ? { ...sentMessage, delivery_status: 'sent', local_id: localId, content }
            : m
        )
      );

      // Also push via WebSocket for real-time delivery to other participants
      if (useWebSocket && wsRef.current?.isConnected) {
        wsRef.current.send({
          type: 'text',
          content: wireContent,
          local_id: localId,
          message_id: sentMessage.id,
          encrypted: isEncrypted,
          already_persisted: true,
        });
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      setMessages((prev) => prev.filter((m) => m.local_id !== localId));
      setInputText(content);
    } finally {
      setSending(false);
    }
  };

  // ── Image attachment ──────────────────────────────────────────

  const handlePickImage = async () => {
    if (!sessionId) return;

    const permResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permResult.granted) {
      Alert.alert('Permission Required', 'Please allow access to your photo library.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
    });

    if (result.canceled || !result.assets?.length) return;

    const asset = result.assets[0];
    const localId = `local_img_${Date.now()}_${++localIdCounterRef.current}`;

    // Optimistic image message
    const optimisticMsg: ExtendedChatMessage = {
      id: localId,
      session_id: sessionId,
      sender_id: user?.id || '',
      sender: 'user',
      sender_name: user?.name,
      content: '[Image]',
      message_type: 'image',
      created_at: new Date().toISOString(),
      delivery_status: 'sending',
      image_url: asset.uri,
      local_id: localId,
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    // Upload via HTTP (FormData)
    try {
      const token = await StorageService.getSecure('auth_token');
      const formData = new FormData();
      formData.append('file', {
        uri: asset.uri,
        name: `image_${Date.now()}.jpg`,
        type: 'image/jpeg',
      } as any);
      formData.append('message_type', 'image');

      const response = await fetch(
        `${API_CONFIG.BASE_URL}/support/chat/sessions/${sessionId}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }
      );

      if (response.ok) {
        const data = await response.json();
        const serverMsg = data.data || data;
        setMessages((prev) =>
          prev.map((m) =>
            m.local_id === localId
              ? { ...serverMsg, delivery_status: 'sent', local_id: localId, image_url: serverMsg.image_url || asset.uri }
              : m
          )
        );
      } else {
        throw new Error('Upload failed');
      }
    } catch (error) {
      console.error('Failed to upload image:', error);
      // Mark as failed
      setMessages((prev) =>
        prev.map((m) =>
          m.local_id === localId ? { ...m, delivery_status: 'sending' } : m
        )
      );
      Alert.alert('Upload Failed', 'Could not send the image. Please try again.');
    }
  };

  // ── Rating submission ─────────────────────────────────────────

  const handleSubmitRating = async () => {
    if (!sessionId || sessionRating.rating === 0) return;
    try {
      await SupportService.closeChatSession(sessionId, sessionRating.rating);
    } catch (e) {
      console.error('Failed to submit rating:', e);
    }
    setShowRatingModal(false);
    setSessionRating({ rating: 0, comment: '' });
    goBackFromChat();
  };

  const handleSkipRating = () => {
    setShowRatingModal(false);
    setSessionRating({ rating: 0, comment: '' });
    goBackFromChat();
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
    if (diffDays < 7) return date.toLocaleDateString([], { weekday: 'long' });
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

  const getMessagesWithSeparators = (): ListItem[] => {
    if (!messages || messages.length === 0) return [];

    const items: ListItem[] = [];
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

  // ── Status helpers ────────────────────────────────────────────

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

  const getDeliveryIcon = (status?: DeliveryStatus) => {
    switch (status) {
      case 'sending': return 'clock-outline';
      case 'sent': return 'check';
      case 'delivered': return 'check-all';
      case 'read': return 'check-all';
      default: return undefined;
    }
  };

  const getDeliveryColor = (status?: DeliveryStatus) => {
    return status === 'read' ? COLORS.info : COLORS.gray400;
  };

  const getConnectionStatusText = (): string => {
    switch (connectionStatus) {
      case 'connected': return 'Online';
      case 'reconnecting': return 'Reconnecting...';
      case 'connecting': return 'Connecting...';
      case 'offline': return 'Offline';
      default: return '';
    }
  };

  const getConnectionStatusColor = (): string => {
    switch (connectionStatus) {
      case 'connected': return COLORS.success;
      case 'reconnecting': return COLORS.warning;
      case 'connecting': return COLORS.warning;
      case 'offline': return COLORS.gray400;
      default: return COLORS.gray400;
    }
  };

  // ── Render message or date separator ──────────────────────────

  const renderItem = ({ item }: { item: ListItem }) => {
    if ('type' in item && item.type === 'date') {
      return (
        <View style={styles.dateSeparator}>
          <View style={styles.dateLine} />
          <Text style={styles.dateLabel}>{item.label}</Text>
          <View style={styles.dateLine} />
        </View>
      );
    }

    const msg = item as ExtendedChatMessage;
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
            {msg.image_url ? (
              <Image
                source={{ uri: msg.image_url }}
                style={styles.messageImage}
                resizeMode="cover"
              />
            ) : (
              <Text
                style={[
                  styles.messageText,
                  isUser ? styles.userMessageText : styles.supportMessageText,
                ]}
              >
                {msg.content}
              </Text>
            )}
          </View>
          <View style={[styles.timestampRow, isUser ? styles.userTimestampRow : styles.supportTimestampRow]}>
            {encryptionActive && (
              <View style={styles.encryptedBadge}>
                <MaterialCommunityIcons name="lock" size={10} color={COLORS.success} />
              </View>
            )}
            <Text
              style={[
                styles.timestamp,
                isUser ? styles.userTimestamp : styles.supportTimestamp,
              ]}
            >
              {formatTime(msg.created_at)}
            </Text>
            {isUser && msg.delivery_status && getDeliveryIcon(msg.delivery_status) && (
              <MaterialCommunityIcons
                name={getDeliveryIcon(msg.delivery_status) as any}
                size={14}
                color={getDeliveryColor(msg.delivery_status)}
                style={{ marginLeft: 4 }}
              />
            )}
          </View>
        </View>
      </View>
    );
  };

  // ── Rating modal ──────────────────────────────────────────────

  const renderRatingModal = () => (
    <Modal
      visible={showRatingModal}
      transparent
      animationType="fade"
      onRequestClose={handleSkipRating}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
          <Text style={styles.modalTitle}>Rate Your Experience</Text>
          <Text style={styles.modalSubtitle}>How was your support chat?</Text>

          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity
                key={star}
                onPress={() => {
                  setSessionRating((prev) => ({ ...prev, rating: star }));
                  Haptics.selectionAsync().catch(() => {});
                }}
              >
                <MaterialCommunityIcons
                  name={star <= sessionRating.rating ? 'star' : 'star-outline'}
                  size={40}
                  color={star <= sessionRating.rating ? COLORS.accent : COLORS.gray300}
                />
              </TouchableOpacity>
            ))}
          </View>

          <TextInput
            style={styles.ratingInput}
            placeholder="Optional comment..."
            placeholderTextColor={COLORS.gray400}
            value={sessionRating.comment}
            onChangeText={(text) => setSessionRating((prev) => ({ ...prev, comment: text }))}
            multiline
            maxLength={500}
          />

          <View style={styles.modalButtons}>
            <TouchableOpacity style={styles.modalSkipBtn} onPress={handleSkipRating}>
              <Text style={styles.modalSkipText}>Skip</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalSubmitBtn, sessionRating.rating === 0 && styles.modalSubmitDisabled]}
              onPress={handleSubmitRating}
              disabled={sessionRating.rating === 0}
            >
              <Text style={styles.modalSubmitText}>Submit</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  // ── HISTORY VIEW ──────────────────────────────────────────────

  if (view === 'history') {
    const activeSessions = sessions.filter(
      (s) => s.status === 'active' || s.status === 'waiting'
    );
    const closedSessions = sessions.filter((s) => s.status === 'closed');

    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => router.back()}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.primary} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: theme.text }]}>Support Chat</Text>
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
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>Active Conversations</Text>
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
                          <View style={styles.sessionLabelRow}>
                            <Text style={styles.sessionLabel}>{getStatusLabel(s.status)}</Text>
                            {s.agent_name && (
                              <View style={styles.onlineBadge}>
                                <View style={styles.onlineBadgeDot} />
                                <Text style={styles.onlineBadgeText}>{s.agent_name}</Text>
                              </View>
                            )}
                          </View>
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
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>Chat History</Text>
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
                          {s.rating && (
                            <View style={styles.ratingRow}>
                              {[1, 2, 3, 4, 5].map((star) => (
                                <MaterialCommunityIcons
                                  key={star}
                                  name={star <= (s.rating || 0) ? 'star' : 'star-outline'}
                                  size={12}
                                  color={star <= (s.rating || 0) ? COLORS.accent : COLORS.gray300}
                                />
                              ))}
                            </View>
                          )}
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
        <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={goBackFromChat}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.primary} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: theme.text }]}>Live Chat</Text>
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
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={goBackFromChat}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <View style={styles.headerTitleRow}>
            <Text style={[styles.title, { color: theme.text }]}>Live Chat</Text>
            {encryptionActive && (
              <MaterialCommunityIcons name="lock" size={16} color={COLORS.success} style={{ marginLeft: 6 }} />
            )}
          </View>
          <View style={styles.onlineIndicator}>
            <View
              style={[
                styles.onlineDot,
                { backgroundColor: isClosed ? COLORS.gray400 : getConnectionStatusColor() },
              ]}
            />
            <Text
              style={[
                styles.onlineText,
                { color: isClosed ? COLORS.gray400 : getConnectionStatusColor() },
              ]}
            >
              {isClosed ? 'Session Closed' : getConnectionStatusText()}
            </Text>
            {encryptionActive && (
              <Text style={styles.encryptedHeaderText}>Encrypted</Text>
            )}
          </View>
        </View>
        <View style={{ width: 24 }} />
      </View>

      {/* Reconnecting banner */}
      {connectionStatus === 'reconnecting' && (
        <View style={styles.reconnectBanner}>
          <ActivityIndicator size="small" color={COLORS.white} />
          <Text style={styles.reconnectBannerText}>Reconnecting...</Text>
        </View>
      )}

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
          keyExtractor={(item: any) => item.key || item.id || item.local_id}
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
          ListFooterComponent={
            agentTyping ? (
              <View style={styles.typingContainer}>
                <View style={styles.avatarContainer}>
                  <MaterialCommunityIcons name="headset" size={16} color={COLORS.white} />
                </View>
                <View style={styles.typingBubble}>
                  <Text style={styles.typingText}>Agent is typing...</Text>
                  <View style={styles.typingDots}>
                    <View style={[styles.typingDot, styles.typingDot1]} />
                    <View style={[styles.typingDot, styles.typingDot2]} />
                    <View style={[styles.typingDot, styles.typingDot3]} />
                  </View>
                </View>
              </View>
            ) : null
          }
        />

        {/* Emoji picker for live chat */}
        {showChatEmoji && !isClosed && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 8, gap: 4, backgroundColor: COLORS.gray50, borderTopWidth: 1, borderTopColor: COLORS.gray200 }}>
            {['😀','😂','😍','😎','🤔','👍','👏','❤️','🔥','✅','⭐','🎉','🙏','💯','😊','😢','✈️','🏖️','🌍','💬','⚠️','✨','📎','📸'].map((emoji) => (
              <TouchableOpacity key={emoji} onPress={() => { setInputText(prev => prev + emoji); setShowChatEmoji(false); }} style={{ padding: 6 }}>
                <Text style={{ fontSize: 22 }}>{emoji}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Input Bar — hidden for closed sessions */}
        {!isClosed && (
          <View style={styles.inputBar}>
            <TouchableOpacity
              style={styles.attachButton}
              onPress={handlePickImage}
            >
              <MaterialCommunityIcons name="image-plus" size={22} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.attachButton}
              onPress={() => setShowChatEmoji(!showChatEmoji)}
            >
              <Text style={{ fontSize: 20 }}>😀</Text>
            </TouchableOpacity>
            <TextInput
              style={styles.chatInput}
              placeholder="Type a message..."
              placeholderTextColor={COLORS.gray400}
              value={inputText}
              onChangeText={(text) => { handleTextChange(text); setShowChatEmoji(false); }}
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
        {isClosed && !showRatingModal && (
          <View style={styles.closedBanner}>
            <MaterialCommunityIcons name="check-circle" size={16} color={COLORS.gray500} />
            <Text style={styles.closedBannerText}>This conversation has been closed</Text>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* Rating Modal */}
      {renderRatingModal()}
    </SafeAreaView>
  );
}

// ── Styles ──────────────────────────────────────────────────────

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
  headerTitleRow: { flexDirection: 'row', alignItems: 'center' },
  encryptedHeaderText: { fontSize: 10, color: COLORS.success, fontWeight: '600', marginLeft: 6 },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.gray900 },
  onlineIndicator: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  onlineDot: { width: 8, height: 8, borderRadius: 4 },
  onlineText: { fontSize: 12, fontWeight: '500' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 },
  connectingText: { fontSize: 16, color: COLORS.gray600, fontWeight: '500' },

  // Reconnect banner
  reconnectBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    backgroundColor: COLORS.warning,
  },
  reconnectBannerText: { fontSize: 13, color: COLORS.white, fontWeight: '600' },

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
  sessionLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sessionLabel: { fontSize: 14, fontWeight: '700', color: COLORS.gray900 },
  sessionTime: { fontSize: 12, color: COLORS.gray500, marginTop: 2 },
  sessionMsgCount: { fontSize: 11, color: COLORS.gray400, marginTop: 2 },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gray50,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  onlineBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.success,
  },
  onlineBadgeText: { fontSize: 11, color: COLORS.gray600, fontWeight: '500' },
  ratingRow: { flexDirection: 'row', gap: 2, marginTop: 4 },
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
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: 8,
  },
  encryptedBadge: { marginRight: 4 },
  timestampRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  userTimestampRow: { justifyContent: 'flex-end' },
  supportTimestampRow: { justifyContent: 'flex-start' },
  timestamp: { fontSize: 11 },
  userTimestamp: { color: COLORS.gray400, textAlign: 'right' },
  supportTimestamp: { color: COLORS.gray400, textAlign: 'left' },

  // Typing indicator
  typingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderBottomLeftRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  typingText: { fontSize: 13, color: COLORS.gray500, fontStyle: 'italic' },
  typingDots: { flexDirection: 'row', gap: 3 },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.gray400,
  },
  typingDot1: { opacity: 0.4 },
  typingDot2: { opacity: 0.6 },
  typingDot3: { opacity: 0.8 },

  // Empty
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 80,
    gap: 12,
  },
  emptyText: { fontSize: 14, color: COLORS.gray400, textAlign: 'center' },

  // Input bar
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    gap: 8,
  },
  attachButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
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

  // Rating modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', color: COLORS.gray900, textAlign: 'center' },
  modalSubtitle: { fontSize: 14, color: COLORS.gray500, textAlign: 'center', marginTop: 8, marginBottom: 20 },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
  ratingInput: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 20,
  },
  modalButtons: { flexDirection: 'row', gap: 12 },
  modalSkipBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    alignItems: 'center',
  },
  modalSkipText: { fontSize: 15, fontWeight: '600', color: COLORS.gray600 },
  modalSubmitBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  modalSubmitDisabled: { opacity: 0.5 },
  modalSubmitText: { fontSize: 15, fontWeight: '700', color: COLORS.white },
});
