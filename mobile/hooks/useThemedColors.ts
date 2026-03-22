/**
 * Provides theme-aware color constants.
 *
 * Components that use COLORS.white, COLORS.gray50, COLORS.gray900 etc
 * can switch to useThemedColors() to get theme-responsive versions.
 *
 * Brand colors (primary, accent, success, error) stay the same.
 * Neutral colors (white, gray, background) change with theme.
 */
import { useMemo } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { COLORS } from '../constants/colors';

export function useThemedColors() {
  const { theme, isDark } = useTheme();

  return useMemo(() => ({
    // Brand colors — always the same (from theme for primary/accent)
    primary: theme.primary,
    primaryLight: COLORS.primaryLight,
    primaryDark: COLORS.primaryDark,
    accent: theme.accent,
    success: theme.success,
    error: theme.error,
    warning: theme.warning,
    info: COLORS.info,

    // Themed neutrals — change with theme
    white: theme.card,
    black: theme.text,
    background: theme.background,
    surface: theme.surface,
    card: theme.card,
    text: theme.text,
    textSecondary: theme.textSecondary,
    border: theme.border,

    // Gray scale — mapped to theme
    gray50: isDark ? '#1F2937' : '#F9FAFB',
    gray100: isDark ? '#374151' : '#F3F4F6',
    gray200: isDark ? '#4B5563' : '#E5E7EB',
    gray300: isDark ? '#6B7280' : '#D1D5DB',
    gray400: isDark ? '#9CA3AF' : '#9CA3AF',
    gray500: theme.textSecondary,
    gray600: isDark ? '#D1D5DB' : '#4B5563',
    gray700: isDark ? '#E5E7EB' : '#374151',
    gray800: isDark ? '#F3F4F6' : '#1F2937',
    gray900: theme.text,

    // Keep original COLORS for gradients and brand-specific uses
    ...COLORS,
  }), [theme, isDark]);
}
