import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  FlatList,
  ViewToken,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../constants/colors';
import { useAppStore } from '../stores/appStore';
import { useTheme } from '../contexts/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface OnboardingPage {
  id: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  iconColor: string;
  iconBg: string;
  title: string;
  subtitle: string;
  description: string;
}

const PAGES: OnboardingPage[] = [
  {
    id: 'save',
    icon: 'piggy-bank',
    iconColor: COLORS.primary,
    iconBg: `${COLORS.primary}15`,
    title: 'Save Smartly',
    subtitle: 'Your travel fund on autopilot',
    description:
      'Set savings goals for your dream trips. Auto-save weekly or monthly and watch your travel fund grow effortlessly.',
  },
  {
    id: 'book',
    icon: 'airplane-takeoff',
    iconColor: COLORS.secondary,
    iconBg: `${COLORS.secondary}15`,
    title: 'Book with Ease',
    subtitle: 'Best prices, zero hassle',
    description:
      'Browse curated destinations, compare deals, and book flights, hotels, and experiences all in one place.',
  },
  {
    id: 'explore',
    icon: 'compass-outline',
    iconColor: COLORS.accent,
    iconBg: `${COLORS.accent}15`,
    title: 'Explore the World',
    subtitle: 'AI-powered trip planning',
    description:
      'Discover hidden gems, get AI-powered recommendations, and plan unforgettable adventures tailored to you.',
  },
  {
    id: 'community',
    icon: 'account-group',
    iconColor: COLORS.info,
    iconBg: `${COLORS.info}15`,
    title: 'Join the Community',
    subtitle: 'Travel is better together',
    description:
      'Connect with fellow travelers, share tips and stories, and find travel buddies for your next adventure.',
  },
];

export default function OnboardingScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);
  const progressAnim = useRef(new Animated.Value(1 / PAGES.length)).current;

  // Animate progress bar on page change
  useEffect(() => {
    Animated.spring(progressAnim, {
      toValue: (currentIndex + 1) / PAGES.length,
      useNativeDriver: false,
      tension: 50,
      friction: 10,
    }).start();
  }, [currentIndex, progressAnim]);

  const handleComplete = () => {
    completeOnboarding();
    router.replace('/auth/login');
  };

  const handleSkip = () => {
    handleComplete();
  };

  const handleNext = () => {
    if (currentIndex < PAGES.length - 1) {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1, animated: true });
    } else {
      handleComplete();
    }
  };

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems.length > 0 && viewableItems[0].index != null) {
        setCurrentIndex(viewableItems[0].index);
      }
    }
  ).current;

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  const isLastPage = currentIndex === PAGES.length - 1;

  const renderPage = ({ item }: { item: OnboardingPage }) => (
    <View style={styles.page}>
      <View style={styles.illustrationArea}>
        <View style={[styles.iconCircle, { backgroundColor: item.iconBg }]}>
          <MaterialCommunityIcons
            name={item.icon}
            size={80}
            color={item.iconColor}
          />
        </View>
      </View>

      <View style={styles.textArea}>
        <Text style={[styles.pageTitle, { color: theme.text }]}>{item.title}</Text>
        <Text style={[styles.pageSubtitle, { color: item.iconColor }]}>{item.subtitle}</Text>
        <Text style={[styles.pageDescription, { color: theme.textSecondary }]}>{item.description}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Skip button */}
      <View style={styles.topBar}>
        <View style={{ width: 60 }} />
        <Text style={styles.appName}>TravelSaver</Text>
        {!isLastPage ? (
          <TouchableOpacity onPress={handleSkip} style={styles.skipButton}>
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 60 }} />
        )}
      </View>

      {/* Swipeable pages */}
      <FlatList
        ref={flatListRef}
        data={PAGES}
        keyExtractor={(item) => item.id}
        renderItem={renderPage}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        getItemLayout={(_, index) => ({
          length: SCREEN_WIDTH,
          offset: SCREEN_WIDTH * index,
          index,
        })}
      />

      {/* Bottom area: progress + dots + button */}
      <View style={styles.bottomArea}>
        {/* Animated progress bar */}
        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBarTrack, { backgroundColor: theme.text + '10' }]}>
            <Animated.View
              style={[
                styles.progressBarFill,
                {
                  backgroundColor: COLORS.primary,
                  width: progressAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                  }),
                },
              ]}
            />
          </View>
          <Text style={[styles.progressStepText, { color: theme.textSecondary }]}>
            {currentIndex + 1} of {PAGES.length}
          </Text>
        </View>

        {/* Dot indicators */}
        <View style={styles.dotsContainer}>
          {PAGES.map((page, index) => (
            <View
              key={page.id}
              style={[
                styles.dot,
                index === currentIndex ? styles.dotActive : styles.dotInactive,
              ]}
            />
          ))}
        </View>

        {/* Action button */}
        <TouchableOpacity
          style={styles.actionButton}
          onPress={handleNext}
          activeOpacity={0.8}
        >
          <Text style={styles.actionButtonText}>
            {isLastPage ? 'Get Started' : 'Next'}
          </Text>
          <MaterialCommunityIcons
            name={isLastPage ? 'check' : 'arrow-right'}
            size={20}
            color={COLORS.white}
          />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  appName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
  },
  skipButton: {
    width: 60,
    alignItems: 'flex-end',
  },
  skipText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.gray500,
  },
  page: {
    width: SCREEN_WIDTH,
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  illustrationArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconCircle: {
    width: 160,
    height: 160,
    borderRadius: 80,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textArea: {
    flex: 0.6,
    alignItems: 'center',
    paddingTop: 20,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.gray900,
    textAlign: 'center',
    marginBottom: 8,
  },
  pageSubtitle: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 14,
  },
  pageDescription: {
    fontSize: 16,
    color: COLORS.gray600,
    textAlign: 'center',
    lineHeight: 24,
  },
  bottomArea: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    alignItems: 'center',
  },
  progressBarContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 10,
  },
  progressBarTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressStepText: {
    fontSize: 12,
    fontWeight: '600',
    minWidth: 36,
    textAlign: 'right',
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    gap: 8,
  },
  dot: {
    borderRadius: 4,
    height: 8,
  },
  dotActive: {
    width: 24,
    backgroundColor: COLORS.primary,
  },
  dotInactive: {
    width: 8,
    backgroundColor: COLORS.gray300,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 32,
    width: '100%',
    gap: 8,
  },
  actionButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.white,
  },
});
