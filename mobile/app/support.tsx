import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Animated,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';
import { ApiClient } from '../services/api';
import { useTheme } from '../contexts/ThemeContext';

const FALLBACK_FAQS = [
  { id: 'f1', question: 'How do I book a trip?', answer: 'Browse destinations, select your preferred package, pick your dates, and complete the checkout. You will receive a confirmation email with your booking details.' },
  { id: 'f2', question: 'What is the cancellation policy?', answer: 'Free cancellation up to 48 hours before your trip. After that, a 20% fee applies. No refund for no-shows.' },
  { id: 'f3', question: 'How do TravelSaver points work?', answer: 'Earn 1 point per KES 100 spent. Points can be redeemed for discounts on future bookings. Higher tiers earn bonus points.' },
  { id: 'f4', question: 'How do I upgrade my membership tier?', answer: 'Your tier upgrades automatically based on accumulated points. Bronze: 0+, Silver: 1000+, Gold: 5000+, Platinum: 10000+ points.' },
  { id: 'f5', question: 'Is my payment information secure?', answer: 'Yes. We use industry-standard encryption and never store your full card details. All payments are processed through secure, PCI-compliant gateways.' },
];

const FAQItem: React.FC<{
  question: string;
  answer: string;
  themeColors: { card: string; text: string; textSecondary: string; border: string };
}> = ({ question, answer, themeColors }) => {
  const [expanded, setExpanded] = useState(false);
  const animHeight = useRef(new Animated.Value(0)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    Animated.parallel([
      Animated.timing(animHeight, {
        toValue: next ? 1 : 0,
        duration: 250,
        useNativeDriver: false,
      }),
      Animated.timing(rotateAnim, {
        toValue: next ? 1 : 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const rotation = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  return (
    <TouchableOpacity
      style={[styles.faqCard, { backgroundColor: themeColors.card, borderColor: themeColors.border }]}
      onPress={toggle}
      activeOpacity={0.7}
    >
      <View style={styles.faqHeader}>
        <Text style={[styles.faqQuestion, { color: themeColors.text }]}>{question}</Text>
        <Animated.View style={{ transform: [{ rotate: rotation }] }}>
          <MaterialCommunityIcons name="chevron-down" size={22} color={COLORS.primary} />
        </Animated.View>
      </View>
      {expanded && (
        <View style={[styles.faqAnswerWrap, { borderTopColor: themeColors.border }]}>
          <Text style={[styles.faqAnswer, { color: themeColors.textSecondary }]}>{answer}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

export default function SupportScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [faqs, setFaqs] = useState<any[]>([]);
  const [loadingFaqs, setLoadingFaqs] = useState(true);
  const [myTickets, setMyTickets] = useState<any[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const [ticketMessages, setTicketMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [attachUrl, setAttachUrl] = useState<string | null>(null);
  const [attachUploading, setAttachUploading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await ApiClient.get<any>('/support/faqs');
        if (res.success && res.data) {
          const items = res.data.items || res.data || [];
          const arr = Array.isArray(items) ? items : [];
          setFaqs(arr.length > 0 ? arr : FALLBACK_FAQS);
        } else {
          setFaqs(FALLBACK_FAQS);
        }
      } catch (e) {
        console.error('FAQ fetch error:', e);
        setFaqs(FALLBACK_FAQS);
      } finally {
        setLoadingFaqs(false);
      }
    })();
  }, []);

  const fetchMyTickets = async () => {
    try {
      setLoadingTickets(true);
      const res = await ApiClient.get<any>('/support/tickets?limit=20');
      if (res.success && res.data) {
        const items = res.data.items || res.data || [];
        setMyTickets(Array.isArray(items) ? items : []);
      }
    } catch (e) {
      console.error('Tickets fetch error:', e);
    } finally {
      setLoadingTickets(false);
    }
  };

  useEffect(() => { fetchMyTickets(); }, []);

  const openTicketDetail = async (ticket: any) => {
    setSelectedTicket(ticket);
    try {
      const res = await ApiClient.get<any>(`/support/tickets/${ticket.id}/messages`);
      if (res.success && res.data) {
        const msgs = res.data.items || res.data || [];
        setTicketMessages(Array.isArray(msgs) ? msgs : []);
      }
    } catch (e) {
      console.error('Messages fetch error:', e);
    }
  };

  const handlePickFile = async () => {
    try {
      const ImagePicker = require('expo-image-picker');
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (result.canceled || !result.assets?.[0]) return;
      setAttachUploading(true);
      const asset = result.assets[0];
      const formData = new FormData();
      formData.append('file', {
        uri: asset.uri,
        type: asset.mimeType || 'image/jpeg',
        name: asset.fileName || 'photo.jpg',
      } as any);
      const res = await ApiClient.post<any>('/support/upload', formData);
      if (res.success && res.data?.url) {
        setAttachUrl(res.data.url);
      } else {
        Alert.alert('Upload Failed', 'Could not upload file.');
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to pick/upload file');
    } finally {
      setAttachUploading(false);
    }
  };

  const handleSendReply = async () => {
    if (!replyText.trim() && !attachUrl) return;
    if (!selectedTicket) return;
    setSendingReply(true);
    try {
      const payload: any = { content: replyText.trim() || '(attachment)' };
      if (attachUrl) payload.attachment_url = attachUrl;
      await ApiClient.post(`/support/tickets/${selectedTicket.id}/messages`, payload);
      setReplyText('');
      setAttachUrl(null);
      openTicketDetail(selectedTicket); // refresh messages
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const handleSubmitTicket = async () => {
    if (!ticketSubject.trim()) {
      Alert.alert('Missing Subject', 'Please enter a subject for your ticket.');
      return;
    }
    if (!ticketMessage.trim()) {
      Alert.alert('Missing Description', 'Please describe your issue.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await ApiClient.post<any>('/support/tickets', {
        subject: ticketSubject.trim(),
        description: ticketMessage.trim(),
        priority: 'medium',
        category: 'general',
      });
      if (res.success) {
        setSubmitted(true);
        setTicketSubject('');
        setTicketMessage('');
        fetchMyTickets();
        setTimeout(() => setSubmitted(false), 5000);
      } else {
        Alert.alert('Error', res.error || 'Failed to submit ticket');
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to submit ticket');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCall = () => {
    Linking.openURL('tel:+254700123456').catch(() =>
      Alert.alert('Cannot Make Call', 'Phone dialer is not available on this device.')
    );
  };

  const handleEmail = () => {
    Linking.openURL('mailto:support@travelsaver.com?subject=Support%20Request').catch(() =>
      Alert.alert('Cannot Open Email', 'Email app is not available on this device.')
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Support</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* Ticket Detail — Full Screen Overlay (OUTSIDE ScrollView) */}
      {selectedTicket && (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1, backgroundColor: theme.background }}
        >
          <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
            <TouchableOpacity onPress={() => { setSelectedTicket(null); setTicketMessages([]); }}>
              <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
            </TouchableOpacity>
            <Text style={[styles.title, { color: theme.text, flex: 1, marginHorizontal: 12 }]} numberOfLines={1}>
              {selectedTicket.subject}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: `${COLORS.primary}15` }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: COLORS.primary }}>{(selectedTicket.status || '').replace('_', ' ').toUpperCase()}</Text>
              </View>
            </View>
          </View>

          <ScrollView
            style={{ flex: 1, padding: 16 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 20 }}
          >
            {/* Ticket Info Card */}
            <View style={{
              backgroundColor: theme.card, borderRadius: 12, padding: 16,
              borderWidth: 1, borderColor: theme.border, marginBottom: 16,
            }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text, marginBottom: 6 }}>{selectedTicket.subject}</Text>
              <Text style={{ fontSize: 13, color: theme.textSecondary, lineHeight: 20 }}>{selectedTicket.description}</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: `${COLORS.accent}15` }}>
                  <Text style={{ fontSize: 10, fontWeight: '600', color: COLORS.accent }}>{(selectedTicket.priority || 'medium').toUpperCase()}</Text>
                </View>
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: `${COLORS.gray200}` }}>
                  <Text style={{ fontSize: 10, fontWeight: '600', color: COLORS.gray600 }}>{selectedTicket.category || 'general'}</Text>
                </View>
              </View>
            </View>

            {/* Messages */}
            <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text, marginBottom: 10 }}>Conversation</Text>
            {ticketMessages.length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 30 }}>
                <MaterialCommunityIcons name="message-text-outline" size={40} color={theme.textSecondary} />
                <Text style={{ textAlign: 'center', color: theme.textSecondary, marginTop: 8, fontSize: 13 }}>
                  No messages yet.{'\n'}Start the conversation below.
                </Text>
              </View>
            ) : (
              ticketMessages.map((msg: any) => {
                const isUser = msg.sender_type === 'user' || msg.role === 'user';
                return (
                  <View key={msg.id} style={{
                    alignSelf: isUser ? 'flex-end' : 'flex-start',
                    backgroundColor: isUser ? COLORS.primary : theme.card,
                    borderRadius: 16,
                    borderBottomRightRadius: isUser ? 4 : 16,
                    borderBottomLeftRadius: isUser ? 16 : 4,
                    padding: 12, marginBottom: 8, maxWidth: '80%',
                    borderWidth: isUser ? 0 : 1, borderColor: theme.border,
                  }}>
                    {!isUser && (
                      <Text style={{ fontSize: 11, fontWeight: '600', color: COLORS.primary, marginBottom: 4 }}>
                        Support Agent{msg.sender_name ? ` (${msg.sender_name})` : ''}
                      </Text>
                    )}
                    {isUser && (
                      <Text style={{ fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.7)', marginBottom: 4 }}>
                        You
                      </Text>
                    )}
                    <Text style={{ fontSize: 14, color: isUser ? COLORS.white : theme.text, lineHeight: 20 }}>
                      {msg.content || msg.message || msg.body}
                    </Text>
                    <Text style={{ fontSize: 10, color: isUser ? 'rgba(255,255,255,0.6)' : theme.textSecondary, marginTop: 4, textAlign: isUser ? 'right' : 'left' }}>
                      {msg.created_at ? new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </Text>
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Reply Input — Always visible at bottom */}
          {selectedTicket.status !== 'closed' ? (
            <View style={{ backgroundColor: theme.card, borderTopWidth: 1, borderTopColor: theme.border }}>
              {/* Attachment preview */}
              {attachUrl && (
                <View style={{ flexDirection: 'row', alignItems: 'center', padding: 8, paddingHorizontal: 16, gap: 8, backgroundColor: `${COLORS.primary}10` }}>
                  <MaterialCommunityIcons name="paperclip" size={14} color={COLORS.primary} />
                  <Text style={{ fontSize: 12, color: COLORS.primary, flex: 1 }} numberOfLines={1}>File attached</Text>
                  <TouchableOpacity onPress={() => setAttachUrl(null)}>
                    <MaterialCommunityIcons name="close-circle" size={18} color={COLORS.gray400} />
                  </TouchableOpacity>
                </View>
              )}
              {/* Emoji picker */}
              {showEmojiPicker && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 8, gap: 4, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  {['😀','😂','😍','😎','🤔','👍','👏','❤️','🔥','✅','⭐','🎉','🙏','💯','😊','😢','✈️','🏖️','🌍','💬','⚠️','✨','📎','📸'].map((emoji) => (
                    <TouchableOpacity key={emoji} onPress={() => { setReplyText(prev => prev + emoji); setShowEmojiPicker(false); }}
                      style={{ padding: 6 }}>
                      <Text style={{ fontSize: 22 }}>{emoji}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              <View style={{ flexDirection: 'row', padding: 10, gap: 6, alignItems: 'flex-end' }}>
                <TouchableOpacity onPress={handlePickFile} disabled={attachUploading}
                  style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}>
                  {attachUploading ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    <MaterialCommunityIcons name="paperclip" size={18} color={COLORS.gray500} />
                  )}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShowEmojiPicker(!showEmojiPicker)}
                  style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}>
                  <Text style={{ fontSize: 18 }}>😀</Text>
                </TouchableOpacity>
                <TextInput
                  style={{
                    flex: 1, backgroundColor: theme.surface, borderRadius: 20,
                    paddingHorizontal: 16, paddingVertical: 8, fontSize: 14, color: theme.text,
                    borderWidth: 1, borderColor: theme.border, maxHeight: 100,
                  }}
                  placeholder="Type your reply..."
                  placeholderTextColor={theme.textSecondary}
                  value={replyText}
                  onChangeText={setReplyText}
                  multiline
                />
                <TouchableOpacity
                  style={{
                    width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primary,
                    alignItems: 'center', justifyContent: 'center',
                    opacity: (!replyText.trim() && !attachUrl) || sendingReply ? 0.5 : 1,
                  }}
                  onPress={handleSendReply}
                  disabled={(!replyText.trim() && !attachUrl) || sendingReply}
                >
                  {sendingReply ? (
                    <ActivityIndicator color={COLORS.white} size="small" />
                  ) : (
                    <MaterialCommunityIcons name="send" size={18} color={COLORS.white} />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={{ padding: 16, backgroundColor: theme.card, borderTopWidth: 1, borderTopColor: theme.border, alignItems: 'center' }}>
              <Text style={{ fontSize: 13, color: theme.textSecondary }}>This ticket is closed. Open a new one if you need help.</Text>
            </View>
          )}
        </KeyboardAvoidingView>
      )}

      {/* Main Support Content */}
      {!selectedTicket && (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* Contact Options */}
          <View style={styles.contactSection}>
            <TouchableOpacity
              style={[styles.contactCard, { backgroundColor: theme.card }]}
              onPress={handleCall}
              activeOpacity={0.7}
            >
              <View style={[styles.contactIconWrap, { backgroundColor: `${COLORS.success}12` }]}>
                <MaterialCommunityIcons name="phone" size={22} color={COLORS.success} />
              </View>
              <Text style={[styles.contactLabel, { color: theme.text }]}>Call Us</Text>
              <Text style={[styles.contactSubtext, { color: theme.textSecondary }]}>+254 700 123 456</Text>
              <Text style={[styles.contactHint, { color: theme.textSecondary }]}>Mon-Fri, 8AM-6PM</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.contactCard, { backgroundColor: theme.card }]}
              onPress={handleEmail}
              activeOpacity={0.7}
            >
              <View style={[styles.contactIconWrap, { backgroundColor: `${COLORS.info}12` }]}>
                <MaterialCommunityIcons name="email-outline" size={22} color={COLORS.info} />
              </View>
              <Text style={[styles.contactLabel, { color: theme.text }]}>Email</Text>
              <Text style={[styles.contactSubtext, { color: theme.textSecondary }]}>support@travelsaver.com</Text>
              <Text style={[styles.contactHint, { color: theme.textSecondary }]}>Response in 24hrs</Text>
            </TouchableOpacity>
          </View>

          {/* Live Chat */}
          <TouchableOpacity
            style={[styles.chatCard, { backgroundColor: theme.card }]}
            onPress={() => router.push('/chat')}
            activeOpacity={0.7}
          >
            <View style={[styles.chatIconWrap, { backgroundColor: `${COLORS.primary}12` }]}>
              <MaterialCommunityIcons name="chat-processing-outline" size={22} color={COLORS.primary} />
            </View>
            <View style={styles.chatContent}>
              <Text style={[styles.chatTitle, { color: theme.text }]}>Live Chat</Text>
              <Text style={[styles.chatSubtext, { color: theme.textSecondary }]}>Chat with our support team in real-time</Text>
            </View>
            <View style={styles.chatBadge}>
              <View style={styles.onlineDot} />
              <Text style={styles.chatBadgeText}>Online</Text>
            </View>
          </TouchableOpacity>

          {/* Support Ticket */}
          <View style={[styles.ticketSection, { backgroundColor: theme.card }]}>
            <View style={styles.ticketHeader}>
              <MaterialCommunityIcons name="ticket-outline" size={20} color={COLORS.primary} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Create Support Ticket</Text>
            </View>

            {submitted ? (
              <View style={styles.successBanner}>
                <MaterialCommunityIcons name="check-circle" size={20} color={COLORS.success} />
                <Text style={styles.successText}>Ticket submitted! We will respond within 24 hours.</Text>
              </View>
            ) : (
              <>
                <TextInput
                  style={[styles.input, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
                  placeholder="Subject"
                  placeholderTextColor={theme.textSecondary}
                  value={ticketSubject}
                  onChangeText={setTicketSubject}
                />
                <TextInput
                  style={[styles.input, styles.messageInput, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
                  placeholder="Describe your issue..."
                  placeholderTextColor={theme.textSecondary}
                  value={ticketMessage}
                  onChangeText={setTicketMessage}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
                <TouchableOpacity
                  style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
                  onPress={handleSubmitTicket}
                  disabled={submitting}
                  activeOpacity={0.8}
                >
                  {submitting ? (
                    <ActivityIndicator color={COLORS.white} size="small" />
                  ) : (
                    <View style={styles.submitRow}>
                      <MaterialCommunityIcons name="send" size={18} color={COLORS.white} />
                      <Text style={styles.submitButtonText}>Submit Ticket</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>

          {/* My Tickets */}
          {myTickets.length > 0 && (
            <View style={[styles.faqSection, { marginTop: 0 }]}>
              <View style={styles.faqSectionHeader}>
                <MaterialCommunityIcons name="ticket-confirmation" size={20} color={COLORS.primary} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>My Tickets ({myTickets.length})</Text>
              </View>
              {myTickets.slice(0, 5).map((ticket: any) => {
                const statusColors: Record<string, string> = { open: COLORS.error, in_progress: '#F59E0B', resolved: COLORS.success, closed: COLORS.gray400 };
                return (
                  <TouchableOpacity
                    key={ticket.id}
                    style={[styles.ticketRow, { backgroundColor: theme.card, borderColor: theme.border }]}
                    onPress={() => openTicketDetail(ticket)}
                    activeOpacity={0.7}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.ticketSubject, { color: theme.text }]} numberOfLines={1}>{ticket.subject}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColors[ticket.status] || COLORS.gray400 }} />
                        <Text style={{ fontSize: 12, color: theme.textSecondary }}>{(ticket.status || '').replace('_', ' ')}</Text>
                        <Text style={{ fontSize: 12, color: theme.textSecondary }}>&middot;</Text>
                        <Text style={{ fontSize: 12, color: theme.textSecondary }}>{ticket.priority}</Text>
                      </View>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={20} color={theme.textSecondary} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* FAQ Section */}
          <View style={styles.faqSection}>
            <View style={styles.faqSectionHeader}>
              <MaterialCommunityIcons name="frequently-asked-questions" size={20} color={COLORS.primary} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Frequently Asked Questions</Text>
            </View>
            {loadingFaqs ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color={COLORS.primary} />
                <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading FAQs...</Text>
              </View>
            ) : (
              faqs.map((item: any) => (
                <FAQItem
                  key={item.id}
                  question={item.question}
                  answer={item.answer}
                  themeColors={{ card: theme.card, text: theme.text, textSecondary: theme.textSecondary, border: theme.border }}
                />
              ))
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      )}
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
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  title: { fontSize: 20, fontWeight: '700' },
  contactSection: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  contactCard: {
    flex: 1,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    ...SHADOWS.small,
  },
  contactIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  contactLabel: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  contactSubtext: { fontSize: 11, textAlign: 'center', marginTop: 2 },
  contactHint: { fontSize: 10, marginTop: 4, fontWeight: '500' },
  chatCard: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...SHADOWS.small,
  },
  chatIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatContent: { flex: 1 },
  chatTitle: { fontSize: 15, fontWeight: '700' },
  chatSubtext: { fontSize: 12, marginTop: 2 },
  chatBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${COLORS.success}15`,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.success,
  },
  chatBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.success,
  },
  ticketSection: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 14,
    padding: 16,
    ...SHADOWS.small,
  },
  ticketHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 12,
  },
  messageInput: { minHeight: 100, textAlignVertical: 'top' },
  submitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitButtonText: { fontSize: 14, fontWeight: '700', color: COLORS.white },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: `${COLORS.success}12`,
    borderRadius: 10,
    padding: 14,
  },
  successText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.success,
    lineHeight: 18,
  },
  faqSection: { marginHorizontal: 16, marginTop: 20, marginBottom: 30 },
  faqSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  faqCard: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
  },
  faqHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  faqQuestion: { fontSize: 14, fontWeight: '700', flex: 1 },
  faqAnswerWrap: {
    borderTopWidth: 1,
    marginTop: 10,
    paddingTop: 10,
  },
  faqAnswer: { fontSize: 13, lineHeight: 20 },
  loadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 24,
  },
  loadingText: { fontSize: 13, fontWeight: '500' },
  ticketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  ticketSubject: {
    fontSize: 14,
    fontWeight: '600',
  },
});
