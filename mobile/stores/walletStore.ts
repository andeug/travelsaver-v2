import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WalletService, WalletBalance, WalletTransaction } from '../services/wallet';

interface PaymentMethod {
  id: string;
  type: 'mpesa' | 'card' | 'bank';
  label: string;
  last4?: string;
  isDefault: boolean;
}

interface WalletState {
  balance: number;
  currency: string;
  pending: number;
  transactions: WalletTransaction[];
  isLoading: boolean;
  error: string | null;
  paymentMethods: PaymentMethod[];

  // Actions
  fetchBalance: () => Promise<void>;
  fetchTransactions: (page?: number) => Promise<void>;
  topUp: (amount: number, method: string) => Promise<WalletTransaction>;
  transfer: (email: string, amount: number, description?: string) => Promise<WalletTransaction>;
  pay: (amount: number, description: string, reference?: string) => Promise<WalletTransaction>;
  refreshWallet: () => Promise<void>;
  clearError: () => void;
  reset: () => void;
}

const ITEMS_PER_PAGE = 20;

export const useWalletStore = create<WalletState>()(
  persist(
    (set, get) => ({
      balance: 0,
      currency: 'KES',
      pending: 0,
      transactions: [],
      isLoading: false,
      error: null,
      paymentMethods: [],

      fetchBalance: async () => {
        try {
          set({ isLoading: true, error: null });
          const data: WalletBalance = await WalletService.getBalance();
          set({
            balance: data.balance,
            currency: data.currency || 'KES',
            pending: data.pending || 0,
            isLoading: false,
          });
        } catch (error: any) {
          set({ error: error.message || 'Failed to fetch balance', isLoading: false });
        }
      },

      fetchTransactions: async (page = 0) => {
        try {
          set({ isLoading: true, error: null });
          const skip = page * ITEMS_PER_PAGE;
          const data = await WalletService.getHistory(skip, ITEMS_PER_PAGE);
          const txs = data.transactions || [];
          if (page === 0) {
            set({ transactions: txs, isLoading: false });
          } else {
            set((state) => ({
              transactions: [...state.transactions, ...txs],
              isLoading: false,
            }));
          }
        } catch (error: any) {
          set({ error: error.message || 'Failed to fetch transactions', isLoading: false });
        }
      },

      topUp: async (amount, method) => {
        try {
          set({ isLoading: true, error: null });
          const tx = await WalletService.topUp(amount, method);
          set((state) => ({
            balance: state.balance + amount,
            transactions: [tx, ...state.transactions],
            isLoading: false,
          }));
          return tx;
        } catch (error: any) {
          set({ error: error.message || 'Top-up failed', isLoading: false });
          throw error;
        }
      },

      transfer: async (email, amount, description) => {
        try {
          set({ isLoading: true, error: null });
          const tx = await WalletService.transfer(email, amount, description);
          set((state) => ({
            balance: state.balance - amount,
            transactions: [tx, ...state.transactions],
            isLoading: false,
          }));
          return tx;
        } catch (error: any) {
          set({ error: error.message || 'Transfer failed', isLoading: false });
          throw error;
        }
      },

      pay: async (amount, description, reference) => {
        try {
          set({ isLoading: true, error: null });
          const tx = await WalletService.pay(amount, description, reference);
          set((state) => ({
            balance: state.balance - amount,
            transactions: [tx, ...state.transactions],
            isLoading: false,
          }));
          return tx;
        } catch (error: any) {
          set({ error: error.message || 'Payment failed', isLoading: false });
          throw error;
        }
      },

      refreshWallet: async () => {
        const { fetchBalance, fetchTransactions } = get();
        await Promise.all([fetchBalance(), fetchTransactions(0)]);
      },

      clearError: () => set({ error: null }),

      reset: () =>
        set({
          balance: 0,
          currency: 'KES',
          pending: 0,
          transactions: [],
          isLoading: false,
          error: null,
          paymentMethods: [],
        }),
    }),
    {
      name: 'wallet-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        balance: state.balance,
        currency: state.currency,
        pending: state.pending,
      }),
    }
  )
);
