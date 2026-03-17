import { create } from 'zustand';
import { BookingsService, Booking, CreateBookingRequest } from '../services/bookings';

type BookingStatus = 'all' | 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';

interface BookingsState {
  bookings: Booking[];
  currentBooking: Booking | null;
  isLoading: boolean;
  error: string | null;
  filters: {
    status: BookingStatus;
  };

  // Actions
  fetchBookings: (status?: BookingStatus) => Promise<void>;
  getBooking: (id: string) => Promise<void>;
  createBooking: (data: CreateBookingRequest) => Promise<Booking>;
  cancelBooking: (id: string) => Promise<void>;
  setFilter: (status: BookingStatus) => void;
  clearError: () => void;
  reset: () => void;
}

export const useBookingsStore = create<BookingsState>()((set, get) => ({
  bookings: [],
  currentBooking: null,
  isLoading: false,
  error: null,
  filters: {
    status: 'all',
  },

  fetchBookings: async (status) => {
    try {
      set({ isLoading: true, error: null });
      const filterStatus = status || get().filters.status;
      const statusParam = filterStatus === 'all' ? undefined : filterStatus;
      const data = await BookingsService.list(0, 50, statusParam);
      set({
        bookings: data.bookings || [],
        isLoading: false,
      });
    } catch (error: any) {
      set({ error: error.message || 'Failed to fetch bookings', isLoading: false });
    }
  },

  getBooking: async (id) => {
    try {
      set({ isLoading: true, error: null });
      const booking = await BookingsService.get(id);
      set({ currentBooking: booking, isLoading: false });
    } catch (error: any) {
      set({ error: error.message || 'Failed to fetch booking', isLoading: false });
    }
  },

  createBooking: async (data) => {
    try {
      set({ isLoading: true, error: null });
      const booking = await BookingsService.create(data);
      set((state) => ({
        bookings: [booking, ...state.bookings],
        currentBooking: booking,
        isLoading: false,
      }));
      return booking;
    } catch (error: any) {
      set({ error: error.message || 'Failed to create booking', isLoading: false });
      throw error;
    }
  },

  cancelBooking: async (id) => {
    try {
      set({ isLoading: true, error: null });
      // Use PATCH to cancel the booking
      const { ApiClient } = require('../services/api');
      const response = await ApiClient.patch(`/bookings/${id}`, { status: 'cancelled' });
      if (!response.success) {
        throw new Error(response.error || 'Failed to cancel booking');
      }
      set((state) => ({
        bookings: state.bookings.map((b) =>
          b.id === id ? { ...b, status: 'cancelled' as const } : b
        ),
        currentBooking:
          state.currentBooking?.id === id
            ? { ...state.currentBooking, status: 'cancelled' as const }
            : state.currentBooking,
        isLoading: false,
      }));
    } catch (error: any) {
      set({ error: error.message || 'Failed to cancel booking', isLoading: false });
      throw error;
    }
  },

  setFilter: (status) => {
    set({ filters: { status } });
    get().fetchBookings(status);
  },

  clearError: () => set({ error: null }),

  reset: () =>
    set({
      bookings: [],
      currentBooking: null,
      isLoading: false,
      error: null,
      filters: { status: 'all' },
    }),
}));
