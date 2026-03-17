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
