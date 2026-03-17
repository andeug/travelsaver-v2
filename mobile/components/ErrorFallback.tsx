import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';

interface ErrorFallbackProps {
  message?: string;
  onRetry?: () => void;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  compact?: boolean;
}

export const ErrorFallback: React.FC<ErrorFallbackProps> = ({
  message = 'Failed to load',
  onRetry,
  icon = 'alert-circle-outline',
  compact = false,
}) => {
  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <MaterialCommunityIcons
        name={icon}
        size={compact ? 32 : 48}
        color={COLORS.gray400}
      />
      <Text style={[styles.message, compact && styles.messageCompact]}>
        {message}
      </Text>
      {onRetry && (
        <TouchableOpacity
          style={styles.retryButton}
          onPress={onRetry}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons
            name="refresh"
            size={16}
            color={COLORS.primary}
          />
          <Text style={styles.retryText}>Try Again</Text>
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
    padding: 16,
  },
  message: {
    fontSize: 16,
    color: COLORS.gray500,
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 16,
    lineHeight: 22,
  },
  messageCompact: {
    fontSize: 14,
    marginTop: 8,
    marginBottom: 12,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.white,
  },
  retryText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
});
