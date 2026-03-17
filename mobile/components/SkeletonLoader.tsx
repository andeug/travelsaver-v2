import React, { useEffect, useRef } from 'react';
import {
  View,
  Animated,
  StyleSheet,
  ViewStyle,
  DimensionValue,
} from 'react-native';
import { useTheme } from '../contexts/ThemeContext';

type SkeletonVariant = 'card' | 'list-item' | 'profile' | 'text-line' | 'image';

interface SkeletonLoaderProps {
  variant?: SkeletonVariant;
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
  count?: number;
}

const ShimmerBlock: React.FC<{
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}> = ({ width = '100%', height = 16, borderRadius = 4, style }) => {
  const { theme, isDark } = useTheme();
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [shimmerAnim]);

  const opacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  const shimmerColor = isDark ? '#374151' : '#E5E7EB';

  return (
    <Animated.View
      style={[
        {
          width: width as DimensionValue,
          height,
          borderRadius,
          backgroundColor: shimmerColor,
          opacity,
        },
        style,
      ]}
    />
  );
};

const CardSkeleton: React.FC = () => {
  const { theme } = useTheme();
  return (
    <View style={[skeletonStyles.card, { backgroundColor: theme.card }]}>
      <ShimmerBlock width="100%" height={180} borderRadius={0} />
      <View style={skeletonStyles.cardContent}>
        <ShimmerBlock width="70%" height={18} borderRadius={4} />
        <ShimmerBlock
          width="50%"
          height={14}
          borderRadius={4}
          style={{ marginTop: 8 }}
        />
        <ShimmerBlock
          width="40%"
          height={14}
          borderRadius={4}
          style={{ marginTop: 8 }}
        />
      </View>
    </View>
  );
};

const ListItemSkeleton: React.FC = () => (
  <View style={skeletonStyles.listItem}>
    <ShimmerBlock width={44} height={44} borderRadius={22} />
    <View style={skeletonStyles.listItemContent}>
      <ShimmerBlock width="60%" height={16} borderRadius={4} />
      <ShimmerBlock
        width="80%"
        height={12}
        borderRadius={4}
        style={{ marginTop: 6 }}
      />
    </View>
  </View>
);

const ProfileSkeleton: React.FC = () => (
  <View style={skeletonStyles.profile}>
    <ShimmerBlock width={80} height={80} borderRadius={40} />
    <ShimmerBlock
      width={160}
      height={20}
      borderRadius={4}
      style={{ marginTop: 12 }}
    />
    <ShimmerBlock
      width={120}
      height={14}
      borderRadius={4}
      style={{ marginTop: 8 }}
    />
  </View>
);

const TextLineSkeleton: React.FC = () => (
  <View style={skeletonStyles.textLine}>
    <ShimmerBlock width="100%" height={14} borderRadius={4} />
    <ShimmerBlock
      width="85%"
      height={14}
      borderRadius={4}
      style={{ marginTop: 8 }}
    />
    <ShimmerBlock
      width="60%"
      height={14}
      borderRadius={4}
      style={{ marginTop: 8 }}
    />
  </View>
);

const ImageSkeleton: React.FC = () => (
  <ShimmerBlock width="100%" height={200} borderRadius={12} />
);

export const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({
  variant = 'text-line',
  width,
  height,
  borderRadius,
  style,
  count = 1,
}) => {
  // If custom dimensions are provided, render a raw shimmer block
  if (width !== undefined || height !== undefined) {
    const items = Array.from({ length: count }, (_, i) => (
      <ShimmerBlock
        key={i}
        width={width}
        height={height}
        borderRadius={borderRadius}
        style={StyleSheet.flatten([i > 0 ? { marginTop: 8 } : undefined, style])}
      />
    ));
    return <>{items}</>;
  }

  const VariantComponent = {
    card: CardSkeleton,
    'list-item': ListItemSkeleton,
    profile: ProfileSkeleton,
    'text-line': TextLineSkeleton,
    image: ImageSkeleton,
  }[variant];

  const items = Array.from({ length: count }, (_, i) => (
    <View key={i} style={i > 0 ? { marginTop: 12 } : undefined}>
      <VariantComponent />
    </View>
  ));

  return <>{items}</>;
};

const skeletonStyles = StyleSheet.create({
  card: {
    borderRadius: 12,
    overflow: 'hidden',
    marginHorizontal: 16,
    marginVertical: 8,
  },
  cardContent: {
    padding: 16,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  listItemContent: {
    flex: 1,
  },
  profile: {
    alignItems: 'center',
    padding: 24,
  },
  textLine: {
    padding: 16,
  },
});
