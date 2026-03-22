import React, { createContext, useContext, useMemo, ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { useAppStore } from '../stores/appStore';
import { Theme, LightTheme, DarkTheme, THEME_MAP } from '../constants/themes';

interface ThemeContextType {
  theme: Theme;
  isDark: boolean;
  themeName: string;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: LightTheme,
  isDark: false,
  themeName: 'light',
});

interface ThemeProviderProps {
  children: ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  const storeTheme = useAppStore((s) => s.theme);
  const systemScheme = useColorScheme();

  const value = useMemo<ThemeContextType>(() => {
    // Check if storeTheme is a custom theme name
    if (storeTheme && THEME_MAP[storeTheme]) {
      const t = THEME_MAP[storeTheme];
      return {
        theme: t,
        isDark: t.statusBar === 'light-content',
        themeName: storeTheme,
      };
    }

    // Fall back to light/dark based on system
    const isDark =
      storeTheme === 'dark' || (storeTheme !== 'light' && systemScheme === 'dark');
    return {
      theme: isDark ? DarkTheme : LightTheme,
      isDark,
      themeName: isDark ? 'dark' : 'light',
    };
  }, [storeTheme, systemScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextType {
  return useContext(ThemeContext);
}
