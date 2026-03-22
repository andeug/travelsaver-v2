import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Theme = string; // Supports: light, dark, ocean, sunset, forest, lavender, midnight_gold

interface AppState {
  isOnline: boolean;
  theme: Theme;
  language: string;
  currency: string;
  hasSeenOnboarding: boolean;

  // Actions
  setOnline: (isOnline: boolean) => void;
  setTheme: (theme: Theme) => void;
  setLanguage: (language: string) => void;
  setCurrency: (currency: string) => void;
  completeOnboarding: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      isOnline: true,
      theme: 'light',
      language: 'en',
      currency: 'KES',
      hasSeenOnboarding: false,

      setOnline: (isOnline) => set({ isOnline }),
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setCurrency: (currency) => set({ currency }),
      completeOnboarding: () => set({ hasSeenOnboarding: true }),
    }),
    {
      name: 'app-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        theme: state.theme,
        language: state.language,
        currency: state.currency,
        hasSeenOnboarding: state.hasSeenOnboarding,
      }),
    }
  )
);
