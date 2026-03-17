import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DestinationsService,
  Destination,
  DestinationListParams,
} from '../services/destinations';

interface DestinationFilters {
  continent?: string;
  sort_by?: string;
  featured_only?: boolean;
}

interface DestinationsState {
  destinations: Destination[];
  featured: Destination[];
  searchResults: Destination[];
  currentDestination: Destination | null;
  filters: DestinationFilters;
  isLoading: boolean;
  error: string | null;

  // Actions
  fetchDestinations: (params?: DestinationListParams) => Promise<void>;
  fetchFeatured: () => Promise<void>;
  getDestination: (id: string) => Promise<void>;
  search: (query: string) => Promise<void>;
  setFilters: (filters: DestinationFilters) => void;
  clearError: () => void;
  reset: () => void;
}

export const useDestinationsStore = create<DestinationsState>()(
  persist(
    (set, get) => ({
      destinations: [],
      featured: [],
      searchResults: [],
      currentDestination: null,
      filters: {},
      isLoading: false,
      error: null,

      fetchDestinations: async (params) => {
        try {
          set({ isLoading: true, error: null });
          const mergedParams: DestinationListParams = {
            ...get().filters,
            ...params,
          };
          const data = await DestinationsService.list(mergedParams);
          set({
            destinations: data.destinations || [],
            isLoading: false,
          });
        } catch (error: any) {
          set({ error: error.message || 'Failed to fetch destinations', isLoading: false });
        }
      },

      fetchFeatured: async () => {
        try {
          set({ isLoading: true, error: null });
          const data = await DestinationsService.list({
            featured_only: true,
            limit: 10,
          });
          set({
            featured: data.destinations || [],
            isLoading: false,
          });
        } catch (error: any) {
          set({ error: error.message || 'Failed to fetch featured destinations', isLoading: false });
        }
      },

      getDestination: async (id) => {
        try {
          set({ isLoading: true, error: null });
          const destination = await DestinationsService.get(id);
          set({ currentDestination: destination, isLoading: false });
        } catch (error: any) {
          set({ error: error.message || 'Failed to fetch destination', isLoading: false });
        }
      },

      search: async (query) => {
        try {
          set({ isLoading: true, error: null });
          const data = await DestinationsService.list({ search: query });
          set({
            searchResults: data.destinations || [],
            isLoading: false,
          });
        } catch (error: any) {
          set({ error: error.message || 'Search failed', isLoading: false });
        }
      },

      setFilters: (filters) => {
        set({ filters });
        get().fetchDestinations();
      },

      clearError: () => set({ error: null }),

      reset: () =>
        set({
          destinations: [],
          featured: [],
          searchResults: [],
          currentDestination: null,
          filters: {},
          isLoading: false,
          error: null,
        }),
    }),
    {
      name: 'destinations-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        destinations: state.destinations,
        featured: state.featured,
      }),
    }
  )
);
