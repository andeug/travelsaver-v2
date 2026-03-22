export interface Theme {
  // Backgrounds
  background: string;
  surface: string;
  card: string;

  // Text
  text: string;
  textSecondary: string;

  // Borders
  border: string;

  // Brand
  primary: string;
  accent: string;

  // Status
  error: string;
  success: string;
  warning: string;

  // Status bar
  statusBar: 'light-content' | 'dark-content';
}

export const LightTheme: Theme = {
  background: '#F9FAFB',
  surface: '#FFFFFF',
  card: '#FFFFFF',

  text: '#111827',
  textSecondary: '#6B7280',

  border: '#F3F4F6',

  primary: '#0F766E',
  accent: '#F59E0B',

  error: '#EF4444',
  success: '#10B981',
  warning: '#F59E0B',

  statusBar: 'dark-content',
};

export const DarkTheme: Theme = {
  background: '#111827',
  surface: '#1F2937',
  card: '#1F2937',

  text: '#F9FAFB',
  textSecondary: '#9CA3AF',

  border: '#374151',

  primary: '#0F766E',
  accent: '#FBBF24',

  error: '#EF4444',
  success: '#10B981',
  warning: '#F59E0B',

  statusBar: 'light-content',
};

// ── Additional Themes ────────────────────────────────────────────────

export const OceanTheme: Theme = {
  background: '#0C1B2A',
  surface: '#132D46',
  card: '#1A3A5C',

  text: '#E0F2FE',
  textSecondary: '#7DD3FC',

  border: '#1E4976',

  primary: '#0284C7',
  accent: '#38BDF8',

  error: '#F87171',
  success: '#34D399',
  warning: '#FBBF24',

  statusBar: 'light-content',
};

export const SunsetTheme: Theme = {
  background: '#1A0A0E',
  surface: '#2D1117',
  card: '#3D1A22',

  text: '#FEE2E2',
  textSecondary: '#FCA5A5',

  border: '#4C1D2E',

  primary: '#E11D48',
  accent: '#FB923C',

  error: '#F87171',
  success: '#4ADE80',
  warning: '#FDE68A',

  statusBar: 'light-content',
};

export const ForestTheme: Theme = {
  background: '#0A1F0A',
  surface: '#122712',
  card: '#1A331A',

  text: '#ECFDF5',
  textSecondary: '#86EFAC',

  border: '#1E4620',

  primary: '#16A34A',
  accent: '#84CC16',

  error: '#FB7185',
  success: '#4ADE80',
  warning: '#FDE047',

  statusBar: 'light-content',
};

export const LavenderTheme: Theme = {
  background: '#F5F3FF',
  surface: '#FFFFFF',
  card: '#FFFFFF',

  text: '#1E1B4B',
  textSecondary: '#6B7280',

  border: '#E9E5FF',

  primary: '#7C3AED',
  accent: '#A78BFA',

  error: '#EF4444',
  success: '#10B981',
  warning: '#F59E0B',

  statusBar: 'dark-content',
};

export const MidnightGoldTheme: Theme = {
  background: '#0F172A',
  surface: '#1E293B',
  card: '#1E293B',

  text: '#F8FAFC',
  textSecondary: '#94A3B8',

  border: '#334155',

  primary: '#D97706',
  accent: '#FBBF24',

  error: '#EF4444',
  success: '#10B981',
  warning: '#F59E0B',

  statusBar: 'light-content',
};

// All themes keyed by name
export const THEME_MAP: Record<string, Theme> = {
  light: LightTheme,
  dark: DarkTheme,
  ocean: OceanTheme,
  sunset: SunsetTheme,
  forest: ForestTheme,
  lavender: LavenderTheme,
  midnight_gold: MidnightGoldTheme,
};

export const THEME_LIST = [
  { key: 'light', label: 'Light', preview: ['#F9FAFB', '#0F766E', '#F59E0B'] },
  { key: 'dark', label: 'Dark', preview: ['#111827', '#0F766E', '#FBBF24'] },
  { key: 'ocean', label: 'Ocean', preview: ['#0C1B2A', '#0284C7', '#38BDF8'] },
  { key: 'sunset', label: 'Sunset', preview: ['#1A0A0E', '#E11D48', '#FB923C'] },
  { key: 'forest', label: 'Forest', preview: ['#0A1F0A', '#16A34A', '#84CC16'] },
  { key: 'lavender', label: 'Lavender', preview: ['#F5F3FF', '#7C3AED', '#A78BFA'] },
  { key: 'midnight_gold', label: 'Midnight Gold', preview: ['#0F172A', '#D97706', '#FBBF24'] },
];
