import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';
import { ApiClient } from '../services/api';
import { useTheme } from '../contexts/ThemeContext';

const FAQItem: React.FC<{ question: string; answer: string }> = ({ question, answer }) => {
  const [expanded, setExpanded] = useState(false);
  return (
    <TouchableOpacity style={styles.faqCard} onPress={() => setExpanded(!expanded)}>
      <View style={styles.faqHeader}>
        <Text style={styles.faqQuestion}>{question}</Text>
        <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={24} color={COLORS.primary} />
      </View>
      {expanded && <Text style={styles.faqAnswer}>{answer}</Text>}
    </TouchableOpacity>
  );
};

export default function SupportScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [faqs, setFaqs] = useState<any[]>([]);
  const [loadingFaqs, setLoadingFaqs] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await ApiClient.get<any>('/support/faqs');
        if (res.success && res.data) {
          const items = res.data.items || res.data || [];
          setFaqs(Array.isArray(items) ? items : []);
        }
      } catch (e) {
        console.error('FAQ fetch error:', e);
      } finally {
        setLoadingFaqs(false);
      }
    })();
  }, []);

  const handleSubmitTicket = async () => {
    if (!ticketSubject || !ticketMessage) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    setSubmitting(true);
    try {
      const res = await ApiClient.post<any>('/support/tickets', {
        subject: ticketSubject,
        description: ticketMessage,
        priority: 'medium',
        category: 'general',
      });
      if (res.success) {
        Alert.alert('Success', 'Your support ticket has been submitted. We will respond within 24 hours.');
        setTicketSubject('');
        setTicketMessage('');
      } else {
        Alert.alert('Error', res.error || 'Failed to submit ticket');
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to submit ticket');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Support</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={[styles.quickActions]}>
          <TouchableOpacity style={[styles.actionCard, { backgroundColor: theme.card }]}>
            <MaterialCommunityIcons name="phone" size={24} color={COLORS.primary} />
            <Text style={styles.actionLabel}>Call Us</Text>
            <Text style={styles.actionSubtext}>+254 700 123 456</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionCard, { backgroundColor: theme.card }]}>
            <MaterialCommunityIcons name="email" size={24} color={COLORS.primary} />
            <Text style={styles.actionLabel}>Email</Text>
            <Text style={styles.actionSubtext}>support@travelsaver.com</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.chatCard} onPress={() => router.push('/chat')}>
          <MaterialCommunityIcons name="chat" size={24} color={COLORS.primary} />
          <View style={styles.chatContent}>
            <Text style={styles.chatTitle}>Live Chat</Text>
            <Text style={styles.chatSubtext}>Chat with our support team in real-time</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={24} color={COLORS.gray400} />
        </TouchableOpacity>

        <View style={[styles.ticketSection, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Create Support Ticket</Text>
          <TextInput style={styles.input} placeholder="Subject" placeholderTextColor={COLORS.gray400} value={ticketSubject} onChangeText={setTicketSubject} />
          <TextInput style={[styles.input, styles.messageInput]} placeholder="Describe your issue..." placeholderTextColor={COLORS.gray400} value={ticketMessage} onChangeText={setTicketMessage} multiline numberOfLines={4} textAlignVertical="top" />
          <TouchableOpacity style={styles.submitButton} onPress={handleSubmitTicket} disabled={submitting}>
            {submitting ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.submitButtonText}>Submit Ticket</Text>}
          </TouchableOpacity>
        </View>

        <View style={styles.faqSection}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Frequently Asked Questions</Text>
          {loadingFaqs ? (
            <ActivityIndicator color={COLORS.primary} style={{ paddingVertical: 20 }} />
          ) : faqs.length === 0 ? (
            <Text style={{ color: COLORS.gray500, paddingVertical: 12 }}>No FAQs available</Text>
          ) : faqs.map((item: any) => (
            <FAQItem key={item.id} question={item.question} answer={item.answer} />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 16, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.gray100 },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.gray900 },
  quickActions: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginVertical: 16 },
  actionCard: { flex: 1, backgroundColor: COLORS.white, borderRadius: 12, padding: 16, alignItems: 'center', ...SHADOWS.small },
  actionLabel: { fontSize: 14, fontWeight: '700', color: COLORS.gray900, marginTop: 8 },
  actionSubtext: { fontSize: 11, color: COLORS.gray600, marginTop: 4 },
  chatCard: { marginHorizontal: 16, backgroundColor: COLORS.white, borderRadius: 12, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, ...SHADOWS.small },
  chatContent: { flex: 1 },
  chatTitle: { fontSize: 14, fontWeight: '700', color: COLORS.gray900 },
  chatSubtext: { fontSize: 12, color: COLORS.gray600, marginTop: 4 },
  ticketSection: { marginHorizontal: 16, marginVertical: 16, backgroundColor: COLORS.white, borderRadius: 12, padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.gray900, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: COLORS.gray200, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12, fontSize: 14, color: COLORS.gray900, backgroundColor: COLORS.gray50, marginBottom: 12 },
  messageInput: { minHeight: 100, textAlignVertical: 'top' },
  submitButton: { backgroundColor: COLORS.primary, borderRadius: 8, paddingVertical: 14, alignItems: 'center' },
  submitButtonText: { fontSize: 14, fontWeight: '700', color: COLORS.white },
  faqSection: { marginHorizontal: 16, marginVertical: 16, marginBottom: 30 },
  faqCard: { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 8 },
  faqHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  faqQuestion: { fontSize: 14, fontWeight: '700', color: COLORS.gray900, flex: 1 },
  faqAnswer: { fontSize: 13, color: COLORS.gray700, marginTop: 12, lineHeight: 20 },
});
