import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';

const FAQ_DATA = [
  {
    id: '1',
    question: 'How do I book a trip?',
    answer:
      'Simply browse destinations, select your dates, and click "Book Now". You can pay with your wallet balance or any payment method.',
  },
  {
    id: '2',
    question: 'Can I cancel my booking?',
    answer:
      'Yes, you can cancel up to 24 hours before your trip for a full refund. Cancellations within 24 hours have a 20% fee.',
  },
  {
    id: '3',
    question: 'How do I earn points?',
    answer:
      'Earn points on every booking and spend. You also get bonus points for saving in our savings goals.',
  },
  {
    id: '4',
    question: 'Is my payment information safe?',
    answer:
      'Yes, we use bank-level encryption and comply with all data protection standards.',
  },
  {
    id: '5',
    question: 'How do I update my profile?',
    answer:
      'Go to Profile tab, tap the edit button, and update your information. Save changes when done.',
  },
];

interface FAQItemProps {
  id: string;
  question: string;
  answer: string;
}

const FAQItem: React.FC<FAQItemProps> = ({ id, question, answer }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <TouchableOpacity
      style={styles.faqCard}
      onPress={() => setExpanded(!expanded)}
    >
      <View style={styles.faqHeader}>
        <Text style={styles.faqQuestion}>{question}</Text>
        <MaterialCommunityIcons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={24}
          color={COLORS.primary}
        />
      </View>
      {expanded && (
        <Text style={styles.faqAnswer}>{answer}</Text>
      )}
    </TouchableOpacity>
  );
};

export default function SupportScreen() {
  const router = useRouter();
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');

  const handleSubmitTicket = () => {
    if (!ticketSubject || !ticketMessage) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    Alert.alert(
      'Success',
      'Your support ticket has been submitted. We will respond within 24 hours.'
    );
    setTicketSubject('');
    setTicketMessage('');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialCommunityIcons
            name="arrow-left"
            size={24}
            color={COLORS.primary}
          />
        </TouchableOpacity>
        <Text style={styles.title}>Support</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.actionCard}>
            <MaterialCommunityIcons
              name="phone"
              size={24}
              color={COLORS.primary}
            />
            <Text style={styles.actionLabel}>Call Us</Text>
            <Text style={styles.actionSubtext}>+1 (555) 123-4567</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionCard}>
            <MaterialCommunityIcons
              name="email"
              size={24}
              color={COLORS.primary}
            />
            <Text style={styles.actionLabel}>Email</Text>
            <Text style={styles.actionSubtext}>support@travelsaver.com</Text>
          </TouchableOpacity>
        </View>

        {/* Live Chat */}
        <TouchableOpacity style={styles.chatCard}>
          <MaterialCommunityIcons
            name="chat-bubble"
            size={24}
            color={COLORS.primary}
          />
          <View style={styles.chatContent}>
            <Text style={styles.chatTitle}>Live Chat</Text>
            <Text style={styles.chatSubtext}>
              Chat with our support team (Available 9AM - 9PM)
            </Text>
          </View>
          <MaterialCommunityIcons
            name="chevron-right"
            size={24}
            color={COLORS.gray400}
          />
        </TouchableOpacity>

        {/* Create Support Ticket */}
        <View style={styles.ticketSection}>
          <Text style={styles.sectionTitle}>Create Support Ticket</Text>

          <TextInput
            style={styles.input}
            placeholder="Subject"
            placeholderTextColor={COLORS.gray400}
            value={ticketSubject}
            onChangeText={setTicketSubject}
          />

          <TextInput
            style={[styles.input, styles.messageInput]}
            placeholder="Describe your issue..."
            placeholderTextColor={COLORS.gray400}
            value={ticketMessage}
            onChangeText={setTicketMessage}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />

          <TouchableOpacity
            style={styles.submitButton}
            onPress={handleSubmitTicket}
          >
            <Text style={styles.submitButtonText}>Submit Ticket</Text>
          </TouchableOpacity>
        </View>

        {/* FAQ */}
        <View style={styles.faqSection}>
          <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>

          {FAQ_DATA.map((item) => (
            <FAQItem
              key={item.id}
              id={item.id}
              question={item.question}
              answer={item.answer}
            />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.gray50,
  },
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
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  quickActions: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    marginVertical: 16,
  },
  actionCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    ...SHADOWS.small,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
    marginTop: 8,
  },
  actionSubtext: {
    fontSize: 11,
    color: COLORS.gray600,
    marginTop: 4,
  },
  chatCard: {
    marginHorizontal: 16,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...SHADOWS.small,
  },
  chatContent: {
    flex: 1,
  },
  chatTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  chatSubtext: {
    fontSize: 12,
    color: COLORS.gray600,
    marginTop: 4,
  },
  ticketSection: {
    marginHorizontal: 16,
    marginVertical: 16,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
    marginBottom: 12,
  },
  messageInput: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
  faqSection: {
    marginHorizontal: 16,
    marginVertical: 16,
    marginBottom: 30,
  },
  faqCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
  faqHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  faqQuestion: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray900,
    flex: 1,
  },
  faqAnswer: {
    fontSize: 13,
    color: COLORS.gray700,
    marginTop: 12,
    lineHeight: 20,
  },
});
