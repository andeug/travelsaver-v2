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
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';
import { ApiClient } from '../services/api';
import { useTheme } from '../contexts/ThemeContext';

interface Message {
  id: string;
  type: 'user' | 'ai';
  text: string;
  timestamp: number;
}

const TypingIndicator: React.FC<{ color: string }> = ({ color }) => {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animate = (dot: Animated.Value, delay: number) => {
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0, duration: 300, useNativeDriver: true }),
        ])
      ).start();
    };
    animate(dot1, 0);
    animate(dot2, 200);
    animate(dot3, 400);
  }, [dot1, dot2, dot3]);

  const dots = [dot1, dot2, dot3];
  return (
    <View style={typingStyles.container}>
      {dots.map((d, i) => (
        <Animated.View
          key={i}
          style={[
            typingStyles.dot,
            { backgroundColor: color, opacity: d, transform: [{ scale: Animated.add(0.7, Animated.multiply(d, 0.3)) }] },
          ]}
        />
      ))}
    </View>
  );
};

const typingStyles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});

export default function AIPlannerScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      type: 'ai',
      text: "Hi! I'm your AI travel planner for East Africa. Tell me:\n\n1. Where do you want to go?\n2. What's your budget (in KES)?\n3. How many days?\n4. What interests you? (wildlife, beach, culture, adventure)\n\nOr just describe your dream trip!",
      timestamp: Date.now(),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showQuickOptions, setShowQuickOptions] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
    return () => clearTimeout(timer);
  }, [messages]);

  const quickPrompts = [
    { label: 'Safari Trip', icon: 'paw' as const, text: 'Plan a 5-day safari trip to Maasai Mara with budget KES 150,000 for 2 people' },
    { label: 'Beach Getaway', icon: 'beach' as const, text: 'Plan a relaxing 4-day beach trip to Diani Beach, budget KES 80,000' },
    { label: 'Budget Trip', icon: 'cash' as const, text: 'What are the cheapest destinations in Kenya for a weekend trip under KES 30,000?' },
    { label: 'Adventure', icon: 'hiking' as const, text: 'Plan an adventure trip with hiking and wildlife, 7 days, budget KES 200,000' },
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

  const handleSendMessage = async (overrideText?: string) => {
    const textToSend = (overrideText || inputText).trim();
    if (!textToSend || isLoading) return;

    const userMessage: Message = {
      id: String(Date.now()),
      type: 'user',
      text: textToSend,
      timestamp: Date.now(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInputText('');
    setIsLoading(true);
    setShowQuickOptions(false);

    try {
      const params = parseUserInput(textToSend);
      const tripResponse = await ApiClient.post<any>('/ai/trip-plan', params);

      if (tripResponse.success && tripResponse.data) {
        const plan = tripResponse.data;
        let responseText = '';

        if (plan.recommendations && plan.recommendations.length > 0) {
          responseText = `Here are my top recommendations:\n\n`;
          plan.recommendations.forEach((rec: any, i: number) => {
            const icons = ['1.', '2.', '3.', '4.', '5.'];
            responseText += `${icons[i % icons.length]} ${rec.destination_name || rec.name}\n`;
            if (rec.match_score) responseText += `   Match: ${Math.round(rec.match_score * 100)}%\n`;
            if (rec.estimated_cost) responseText += `   Est. cost: KES ${rec.estimated_cost.toLocaleString()}\n`;
            if (rec.best_season) responseText += `   Best time: ${rec.best_season}\n`;
            if (rec.highlights) responseText += `   Highlights: ${rec.highlights.join(', ')}\n`;
            responseText += '\n';
          });
          responseText += `Would you like me to create a detailed budget breakdown for any of these?`;
        } else if (plan.itinerary) {
          responseText = `Here's your ${params.duration_days}-day itinerary:\n\n`;
          if (Array.isArray(plan.itinerary)) {
            plan.itinerary.forEach((day: any) => {
              responseText += `Day ${day.day}: ${day.title || day.activity}\n`;
              if (day.description) responseText += `   ${day.description}\n`;
              responseText += '\n';
            });
          }
          if (plan.total_estimated_cost) {
            responseText += `\nTotal estimated cost: KES ${plan.total_estimated_cost.toLocaleString()}`;
          }
        } else {
          responseText = formatGenericResponse(plan);
        }

        setMessages(prev => [...prev, {
          id: String(Date.now() + 1),
          type: 'ai',
          text: responseText,
          timestamp: Date.now(),
        }]);
      } else {
        const recResponse = await ApiClient.post<any>('/ai/recommendations', {
          interests: params.interests,
          limit: 5,
        });

        if (recResponse.success && recResponse.data) {
          const recs = Array.isArray(recResponse.data) ? recResponse.data : recResponse.data.recommendations || [];
          let responseText = `Based on your interests, here are my recommendations:\n\n`;

          if (recs.length > 0) {
            recs.forEach((rec: any, i: number) => {
              responseText += `${i + 1}. ${rec.name || rec.destination_name}\n`;
              if (rec.country) responseText += `   Location: ${rec.country}\n`;
              if (rec.price_from) responseText += `   From KES ${rec.price_from.toLocaleString()}\n`;
              if (rec.rating) responseText += `   Rating: ${rec.rating}/5\n`;
              responseText += '\n';
            });
          } else {
            responseText = `I'd love to help you plan your trip! Here are some popular options:\n\nMaasai Mara - Safari (from KES 35,000)\nDiani Beach - Beach (from KES 25,000)\nMount Kenya - Adventure (from KES 40,000)\nAmboseli - Wildlife (from KES 30,000)\n\nTell me more about what you're looking for!`;
          }

          setMessages(prev => [...prev, {
            id: String(Date.now() + 1),
            type: 'ai',
            text: responseText,
            timestamp: Date.now(),
          }]);
        } else {
          throw new Error('Could not get recommendations');
        }
      }

      // Fetch smart alerts silently
      try {
        const alertsResponse = await ApiClient.get<any>('/ai/smart-alerts');
        if (alertsResponse.success && alertsResponse.data && Array.isArray(alertsResponse.data) && alertsResponse.data.length > 0) {
          const alertText = `Smart Alerts:\n` + alertsResponse.data.slice(0, 3).map((a: any) =>
            `- ${a.message || a.title || a.alert}`
          ).join('\n');

          setMessages(prev => [...prev, {
            id: String(Date.now() + 2),
            type: 'ai',
            text: alertText,
            timestamp: Date.now(),
          }]);
        }
      } catch { /* silent */ }
    } catch (_error: any) {
      setMessages(prev => [...prev, {
        id: String(Date.now() + 1),
        type: 'ai',
        text: `I'm having trouble connecting right now. Here are some popular East African destinations:\n\nMaasai Mara National Reserve - World-famous for the Great Migration\nDiani Beach - Pristine white sand beaches\nMount Kenya - Africa's second highest peak\nAmboseli National Park - Best views of Kilimanjaro\nLake Nakuru - Flamingo paradise\n\nTry asking about a specific destination or budget!`,
        timestamp: Date.now(),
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

  const handleNewChat = () => {
    setMessages([{
      id: '1',
      type: 'ai',
      text: "Hi! Tell me about your dream trip and I'll help you plan it!",
      timestamp: Date.now(),
    }]);
    setShowQuickOptions(true);
    setInputText('');
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={[styles.title, { color: theme.text }]}>AI Travel Planner</Text>
          <View style={styles.headerSubRow}>
            <View style={styles.onlineDot} />
            <Text style={[styles.headerSub, { color: theme.textSecondary }]}>Online</Text>
          </View>
        </View>
        <TouchableOpacity onPress={handleNewChat} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <MaterialCommunityIcons name="chat-plus-outline" size={24} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.messagesContainer}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((message) => (
            <View key={message.id} style={styles.messageRow}>
              {message.type === 'ai' && (
                <View style={styles.aiBotIcon}>
                  <MaterialCommunityIcons name="robot-outline" size={16} color={COLORS.primary} />
                </View>
              )}
              <View
                style={[
                  styles.messageBubble,
                  message.type === 'user'
                    ? styles.userMessage
                    : [styles.aiMessage, { backgroundColor: theme.card, borderColor: theme.border }],
                ]}
              >
                <Text style={[
                  styles.messageText,
                  message.type === 'user'
                    ? styles.userMessageText
                    : [styles.aiMessageText, { color: theme.text }],
                ]}>
                  {message.text}
                </Text>
                <Text style={[
                  styles.messageTime,
                  { color: message.type === 'user' ? 'rgba(255,255,255,0.6)' : theme.textSecondary },
                ]}>
                  {formatTime(message.timestamp)}
                </Text>
              </View>
            </View>
          ))}

          {isLoading && (
            <View style={styles.messageRow}>
              <View style={styles.aiBotIcon}>
                <MaterialCommunityIcons name="robot-outline" size={16} color={COLORS.primary} />
              </View>
              <View style={[styles.messageBubble, styles.aiMessage, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <TypingIndicator color={COLORS.primary} />
                <Text style={[styles.typingText, { color: theme.textSecondary }]}>Planning your trip...</Text>
              </View>
            </View>
          )}

          {showQuickOptions && (
            <View style={[styles.quickOptions, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.quickTitle, { color: theme.textSecondary }]}>Quick suggestions</Text>
              <View style={styles.quickGrid}>
                {quickPrompts.map((prompt, i) => (
                  <TouchableOpacity
                    key={i}
                    style={[styles.quickButton, { borderColor: `${COLORS.primary}30` }]}
                    onPress={() => handleSendMessage(prompt.text)}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons name={prompt.icon} size={18} color={COLORS.primary} style={{ marginBottom: 4 }} />
                    <Text style={styles.quickButtonText}>{prompt.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          <View style={{ height: 16 }} />
        </ScrollView>

        <View style={[styles.inputArea, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
          <View style={[styles.inputContainer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <TextInput
              ref={inputRef}
              style={[styles.input, { color: theme.text }]}
              placeholder="Ask about destinations, budget..."
              placeholderTextColor={theme.textSecondary}
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={500}
              editable={!isLoading}
              returnKeyType="send"
              blurOnSubmit={false}
              onSubmitEditing={() => handleSendMessage()}
            />
            <TouchableOpacity
              onPress={() => handleSendMessage()}
              disabled={!inputText.trim() || isLoading}
              style={[
                styles.sendButton,
                inputText.trim() && !isLoading
                  ? { backgroundColor: COLORS.primary }
                  : { backgroundColor: theme.border },
              ]}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons
                name="send"
                size={18}
                color={COLORS.white}
              />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  headerCenter: { flex: 1 },
  title: { fontSize: 18, fontWeight: '700' },
  headerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.success,
  },
  headerSub: { fontSize: 12, fontWeight: '500' },
  keyboardAvoid: { flex: 1 },
  messagesContainer: { flex: 1, paddingVertical: 12, paddingHorizontal: 16 },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 4,
    gap: 8,
  },
  aiBotIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: `${COLORS.primary}15`,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  messageBubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
  },
  userMessage: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
    marginLeft: 'auto',
  },
  aiMessage: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderBottomLeftRadius: 4,
  },
  messageText: { fontSize: 14, lineHeight: 21 },
  userMessageText: { color: COLORS.white, fontWeight: '500' },
  aiMessageText: {},
  messageTime: {
    fontSize: 10,
    marginTop: 4,
    textAlign: 'right',
    fontWeight: '500',
  },
  typingText: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 4,
  },
  quickOptions: {
    marginTop: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  quickTitle: { fontSize: 13, fontWeight: '600', marginBottom: 10 },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickButton: {
    width: '48%',
    backgroundColor: `${COLORS.primary}08`,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  quickButtonText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  inputArea: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 100,
    paddingVertical: 8,
    fontSize: 14,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
});
