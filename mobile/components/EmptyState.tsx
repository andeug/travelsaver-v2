import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';

type EmptyStateVariant =
  | 'no-bookings'
  | 'no-notifications'
  | 'no-results'
  | 'no-savings';

interface EmptyStateAction {
  label: string;
  onPress: () => void;
}

interface EmptyStateProps {
  variant?: EmptyStateVariant;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  title?: string;
  description?: string;
  action?: EmptyStateAction;
}

const VARIANT_CONFIG: Record<
  EmptyStateVariant,
  {
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    title: string;
    description: string;
  }
> = {
  'no-bookings': {
    icon: 'airplane-off',
    title: 'No Bookings Yet',
    description:
      'Start exploring destinations and make your first booking to see it here.',
  },
  'no-notifications': {
    icon: 'bell-off-outline',
    title: 'No Notifications',
    description: 'You are all caught up! Check back later for new updates.',
  },
  'no-results': {
    icon: 'magnify-close',
    title: 'No Results Found',
    description:
      'Try adjusting your search or filters to find what you are looking for.',
  },
  'no-savings': {
    icon: 'piggy-bank-outline',
    title: 'No Savings Plans',
    description:
      'Start a savings plan to save towards your dream trip. Every bit counts!',
  },
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  variant,
  icon,
  title,
  description,
  action,
}) => {
  const config = variant ? VARIANT_CONFIG[variant] : null;
  const resolvedIcon = icon ?? config?.icon ?? 'information-outline';
  const resolvedTitle = title ?? config?.title ?? 'Nothing here';
  const resolvedDescription =
    description ?? config?.description ?? 'There is nothing to display.';

  return (
    <View style={styles.container}>
      <View style={styles.iconContainer}>
        <MaterialCommunityIcons
          name={resolvedIcon}
          size={56}
          color={COLORS.gray300}
        />
      </View>
      <Text style={styles.title}>{resolvedTitle}</Text>
      <Text style={styles.description}>{resolvedDescription}</Text>
      {action && (
        <TouchableOpacity
          style={styles.actionButton}
          onPress={action.onPress}
          activeOpacity={0.7}
        >
          <Text style={styles.actionButtonText}>{action.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.gray100,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray800,
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: COLORS.gray500,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
    marginBottom: 24,
  },
  actionButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  actionButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.white,
  },
});
