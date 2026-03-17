import React, { createContext, useContext, useMemo, ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { useAppStore } from '../stores/appStore';
import { Theme, LightTheme, DarkTheme } from '../constants/themes';

interface ThemeContextType {
  theme: Theme;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: LightTheme,
  isDark: false,
});

interface ThemeProviderProps {
  children: ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  const storeTheme = useAppStore((s) => s.theme);
  const systemScheme = useColorScheme();

  const value = useMemo<ThemeContextType>(() => {
    // Store preference takes priority; fall back to system appearance
    const isDark =
      storeTheme === 'dark' || (storeTheme !== 'light' && systemScheme === 'dark');
    return {
      theme: isDark ? DarkTheme : LightTheme,
      isDark,
    };
  }, [storeTheme, systemScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextType {
  return useContext(ThemeContext);
}
