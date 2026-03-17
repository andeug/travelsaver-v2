import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { useTheme } from '../contexts/ThemeContext';

type EmptyStateVariant =
  | 'no-bookings'
  | 'no-notifications'
  | 'no-results'
  | 'no-savings';

interface EmptyStateAction {
  label: string;
  onPress: () => void;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
}

interface EmptyStateProps {
  variant?: EmptyStateVariant;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  title?: string;
  subtitle?: string;
  /** @deprecated Use subtitle instead */
  description?: string;
  action?: EmptyStateAction;
  compact?: boolean;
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
      'No bookings yet \u2014 time to plan your next adventure!',
  },
  'no-notifications': {
    icon: 'bell-check-outline',
    title: 'All Caught Up!',
    description: 'No notifications right now. We\'ll let you know when something happens.',
  },
  'no-results': {
    icon: 'magnify-close',
    title: 'No Results Found',
    description:
      'Try adjusting your search or filters to find what you are looking for.',
  },
  'no-savings': {
    icon: 'piggy-bank-outline',
    title: 'Start Saving Today',
    description:
      'Start saving for your dream trip! Every little bit brings you closer.',
  },
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  variant,
  icon,
  title,
  subtitle,
  description,
  action,
  compact = false,
}) => {
  const { theme } = useTheme();
  const config = variant ? VARIANT_CONFIG[variant] : null;
  const resolvedIcon = icon ?? config?.icon ?? 'information-outline';
  const resolvedTitle = title ?? config?.title ?? 'Nothing here';
  const resolvedDescription =
    subtitle ?? description ?? config?.description ?? 'There is nothing to display.';

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <View style={[styles.iconContainer, { backgroundColor: `${theme.primary}10` }]}>
        <MaterialCommunityIcons
          name={resolvedIcon}
          size={compact ? 40 : 56}
          color={theme.primary}
        />
      </View>
      <Text style={[styles.title, { color: theme.text }, compact && styles.titleCompact]}>
        {resolvedTitle}
      </Text>
      <Text style={[styles.description, { color: theme.textSecondary }, compact && styles.descriptionCompact]}>
        {resolvedDescription}
      </Text>
      {action && (
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: theme.primary }]}
          onPress={action.onPress}
          activeOpacity={0.7}
        >
          {action.icon && (
            <MaterialCommunityIcons name={action.icon} size={18} color={COLORS.white} style={{ marginRight: 6 }} />
          )}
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
  containerCompact: {
    flex: 0,
    padding: 24,
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  titleCompact: {
    fontSize: 16,
  },
  description: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
    marginBottom: 24,
  },
  descriptionCompact: {
    fontSize: 13,
    marginBottom: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  actionButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.white,
  },
});
