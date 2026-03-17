import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../constants/colors';
import { ApiClient } from '../services/api';
import { useTheme } from '../contexts/ThemeContext';

interface Message {
  id: string;
  type: 'user' | 'ai';
  text: string;
}

export default function AIPlannerScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      type: 'ai',
      text: "Hi! I'm your AI travel planner for East Africa. Tell me:\n\n1. Where do you want to go?\n2. What's your budget (in KES)?\n3. How many days?\n4. What interests you? (wildlife, beach, culture, adventure)\n\nOr just describe your dream trip!",
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showQuickOptions, setShowQuickOptions] = useState(true);

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages]);

  const quickPrompts = [
    { label: 'Plan a Safari', text: 'Plan a 5-day safari trip to Maasai Mara with budget KES 150,000 for 2 people' },
    { label: 'Beach Getaway', text: 'Plan a relaxing 4-day beach trip to Diani Beach, budget KES 80,000' },
    { label: 'Budget Trip', text: 'What are the cheapest destinations in Kenya for a weekend trip under KES 30,000?' },
    { label: 'Adventure Trip', text: 'Plan an adventure trip with hiking and wildlife, 7 days, budget KES 200,000' },
  ];

  const parseUserInput = (text: string) => {
    const budgetMatch = text.match(/(\d[\d,]*)\s*(kes|ksh|shillings?)?/i);
    const daysMatch = text.match(/(\d+)\s*days?/i);
    const interests: string[] = [];
    if (/safari|wildlife|animal/i.test(text)) interests.push('wildlife');
    if (/beach|coast|ocean|sea/i.test(text)) interests.push('beach');
    if (/culture|history|museum/i.test(text)) interests.push('culture');
    if (/adventure|hik|climb|trek/i.test(text)) interests.push('adventure');
    if (/food|cuisine|restaurant/i.test(text)) interests.push('food');

    return {
      budget: budgetMatch ? parseInt(budgetMatch[1].replace(/,/g, '')) : 100000,
      duration_days: daysMatch ? parseInt(daysMatch[1]) : 5,
      interests: interests.length > 0 ? interests : ['wildlife', 'culture'],
      travelers: 2,
    };
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() || isLoading) return;

    const userText = inputText.trim();
    const userMessage: Message = {
      id: String(Date.now()),
      type: 'user',
      text: userText,
    };

    setMessages(prev => [...prev, userMessage]);
    setInputText('');
    setIsLoading(true);
    setShowQuickOptions(false);

    try {
      // Try trip planner first
      const params = parseUserInput(userText);
      const tripResponse = await ApiClient.post<any>('/ai/trip-plan', params);

      if (tripResponse.success && tripResponse.data) {
        const plan = tripResponse.data;
        let responseText = '';

        if (plan.recommendations && plan.recommendations.length > 0) {
          responseText = `Here are my top recommendations:\n\n`;
          plan.recommendations.forEach((rec: any, i: number) => {
            const icons = ['🌍', '🏖️', '🏔️', '🌿', '🦁'];
            responseText += `${icons[i % icons.length]} **${rec.destination_name || rec.name}**\n`;
            if (rec.match_score) responseText += `   Match: ${Math.round(rec.match_score * 100)}%\n`;
            if (rec.estimated_cost) responseText += `   Est. cost: KES ${rec.estimated_cost.toLocaleString()}\n`;
            if (rec.best_season) responseText += `   Best time: ${rec.best_season}\n`;
            if (rec.highlights) responseText += `   Highlights: ${rec.highlights.join(', ')}\n`;
            responseText += '\n';
          });
          responseText += `💡 Would you like me to create a detailed budget breakdown for any of these?`;
        } else if (plan.itinerary) {
          responseText = `Here's your ${params.duration_days}-day itinerary:\n\n`;
          if (Array.isArray(plan.itinerary)) {
            plan.itinerary.forEach((day: any) => {
              responseText += `📅 Day ${day.day}: ${day.title || day.activity}\n`;
              if (day.description) responseText += `   ${day.description}\n`;
              responseText += '\n';
            });
          }
          if (plan.total_estimated_cost) {
            responseText += `\n💰 Total estimated cost: KES ${plan.total_estimated_cost.toLocaleString()}`;
          }
        } else {
          responseText = formatGenericResponse(plan);
        }

        setMessages(prev => [...prev, {
          id: String(Date.now() + 1),
          type: 'ai',
          text: responseText,
        }]);
      } else {
        // Fallback to recommendations
        const recResponse = await ApiClient.post<any>('/ai/recommendations', {
          interests: params.interests,
          limit: 5,
        });

        if (recResponse.success && recResponse.data) {
          const recs = Array.isArray(recResponse.data) ? recResponse.data : recResponse.data.recommendations || [];
          let responseText = `Based on your interests, here are my recommendations:\n\n`;

          if (recs.length > 0) {
            recs.forEach((rec: any, i: number) => {
              responseText += `${i + 1}. 🌍 **${rec.name || rec.destination_name}**\n`;
              if (rec.country) responseText += `   📍 ${rec.country}\n`;
              if (rec.price_from) responseText += `   💰 From KES ${rec.price_from.toLocaleString()}\n`;
              if (rec.rating) responseText += `   ⭐ ${rec.rating}/5\n`;
              responseText += '\n';
            });
          } else {
            responseText = `I'd love to help you plan your trip! Here are some popular options:\n\n🦁 Maasai Mara - Safari (from KES 35,000)\n🏖️ Diani Beach - Beach (from KES 25,000)\n🏔️ Mount Kenya - Adventure (from KES 40,000)\n🌿 Amboseli - Wildlife (from KES 30,000)\n\nTell me more about what you're looking for!`;
          }

          setMessages(prev => [...prev, {
            id: String(Date.now() + 1),
            type: 'ai',
            text: responseText,
          }]);
        } else {
          throw new Error('Could not get recommendations');
        }
      }

      // Also fetch smart alerts silently
      try {
        const alertsResponse = await ApiClient.get<any>('/ai/smart-alerts');
        if (alertsResponse.success && alertsResponse.data && Array.isArray(alertsResponse.data) && alertsResponse.data.length > 0) {
          const alertText = `\n🔔 Smart Alerts:\n` + alertsResponse.data.slice(0, 3).map((a: any) =>
            `• ${a.message || a.title || a.alert}`
          ).join('\n');

          setMessages(prev => [...prev, {
            id: String(Date.now() + 2),
            type: 'ai',
            text: alertText,
          }]);
        }
      } catch {}
    } catch (error: any) {
      setMessages(prev => [...prev, {
        id: String(Date.now() + 1),
        type: 'ai',
        text: `I'm having trouble connecting to the AI service right now. Here are some popular East African destinations:\n\n🦁 Maasai Mara National Reserve - World-famous for the Great Migration\n🏖️ Diani Beach - Pristine white sand beaches\n🏔️ Mount Kenya - Africa's second highest peak\n🌿 Amboseli National Park - Best views of Kilimanjaro\n🦒 Lake Nakuru - Flamingo paradise\n\nTry asking about a specific destination or budget!`,
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const formatGenericResponse = (data: any): string => {
    if (typeof data === 'string') return data;
    const text = JSON.stringify(data, null, 2);
    if (text.length > 500) return text.substring(0, 500) + '...';
    return text;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>AI Travel Planner</Text>
        <TouchableOpacity onPress={() => {
          setMessages([{ id: '1', type: 'ai', text: "Hi! Tell me about your dream trip and I'll help you plan it!" }]);
          setShowQuickOptions(true);
        }}>
          <MaterialCommunityIcons name="refresh" size={24} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.messagesContainer}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {messages.map((message) => (
            <View
              key={message.id}
              style={[
                styles.messageBubble,
                message.type === 'user' ? styles.userMessage : styles.aiMessage,
              ]}
            >
              {message.type === 'ai' && (
                <MaterialCommunityIcons name="robot" size={16} color={COLORS.primary} style={{ marginBottom: 4 }} />
              )}
              <Text style={[styles.messageText, message.type === 'user' ? styles.userMessageText : styles.aiMessageText]}>
                {message.text}
              </Text>
            </View>
          ))}

          {isLoading && (
            <View style={[styles.messageBubble, styles.aiMessage]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.aiMessageText}>Planning your trip...</Text>
              </View>
            </View>
          )}

          {showQuickOptions && (
            <View style={[styles.quickOptions, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={styles.quickTitle}>Quick suggestions:</Text>
              {quickPrompts.map((prompt, i) => (
                <TouchableOpacity
                  key={i}
                  style={styles.quickButton}
                  onPress={() => { setInputText(prompt.text); }}
                >
                  <Text style={styles.quickButtonText}>{prompt.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>

        <View style={[styles.inputArea, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Ask about destinations, budget, itinerary..."
              placeholderTextColor={COLORS.gray400}
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={500}
              editable={!isLoading}
            />
            <TouchableOpacity onPress={handleSendMessage} disabled={!inputText.trim() || isLoading}>
              <MaterialCommunityIcons
                name="send"
                size={24}
                color={inputText.trim() && !isLoading ? COLORS.primary : COLORS.gray300}
              />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 16,
    backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.gray100,
  },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.gray900 },
  keyboardAvoid: { flex: 1 },
  messagesContainer: { flex: 1, paddingVertical: 16, paddingHorizontal: 16 },
  messageBubble: { marginVertical: 6, maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16 },
  userMessage: { alignSelf: 'flex-end', backgroundColor: COLORS.primary, borderBottomRightRadius: 4 },
  aiMessage: { alignSelf: 'flex-start', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.gray200, borderBottomLeftRadius: 4 },
  messageText: { fontSize: 14, lineHeight: 21 },
  userMessageText: { color: COLORS.white, fontWeight: '500' },
  aiMessageText: { color: COLORS.gray900 },
  quickOptions: { marginTop: 12, padding: 12, backgroundColor: COLORS.white, borderRadius: 12, borderWidth: 1, borderColor: COLORS.gray200 },
  quickTitle: { fontSize: 13, fontWeight: '600', color: COLORS.gray600, marginBottom: 8 },
  quickButton: { backgroundColor: `${COLORS.primary}10`, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, marginBottom: 8, borderWidth: 1, borderColor: `${COLORS.primary}30` },
  quickButtonText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  inputArea: { backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.gray100, paddingHorizontal: 12, paddingVertical: 12 },
  inputContainer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, backgroundColor: COLORS.gray50, borderRadius: 24, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 1, borderColor: COLORS.gray200 },
  input: { flex: 1, minHeight: 40, maxHeight: 100, paddingVertical: 8, fontSize: 14, color: COLORS.gray900 },
});
