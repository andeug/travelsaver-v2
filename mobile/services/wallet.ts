import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface Wallet {
  id: string;
  user_id: string;
  balance: number;
  currency: string;
  status: 'active' | 'frozen' | 'closed';
  created_at: string;
  updated_at: string;
}

export interface WalletBalance {
  balance: number;
  currency: string;
  pending: number;
}

export interface WalletTransaction {
  id: string;
  wallet_id: string;
  type: 'top_up' | 'payment' | 'transfer_in' | 'transfer_out' | 'refund' | 'withdrawal';
  amount: number;
  currency: string;
  description: string;
  reference?: string;
  status: 'pending' | 'completed' | 'failed' | 'reversed';
  created_at: string;
}

export interface TopUpRequest {
  amount: number;
  payment_method: string;
}

export interface PayRequest {
  amount: number;
  description: string;
  reference?: string;
}

export interface TransferRequest {
  recipient_email: string;
  amount: number;
  description?: string;
}

export interface TransactionHistoryResponse {
  transactions: WalletTransaction[];
  total: number;
  skip: number;
  limit: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class WalletService {
  /**
   * Get the current user's wallet
   */
  static async getWallet(): Promise<Wallet> {
    const response = await ApiClient.get<Wallet>('/wallet');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch wallet');
    }

    return response.data;
  }

  /**
   * Get wallet balance
   */
  static async getBalance(): Promise<WalletBalance> {
    const response = await ApiClient.get<WalletBalance>('/wallet/balance');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch balance');
    }

    return response.data;
  }

  /**
   * Top up wallet
   */
  static async topUp(amount: number, payment_method: string): Promise<WalletTransaction> {
    // Backend returns the updated WalletResponse (wallet object), not a transaction
    const response = await ApiClient.post<any>('/wallet/top-up', {
      amount,
      payment_method,
    });

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Top-up failed');
    }

    // Normalize: backend returns wallet, synthesize a transaction-like object for UI
    const data = response.data;
    if (data.balance !== undefined && !data.wallet_id) {
      return {
        id: data.id || '',
        wallet_id: data.id || '',
        type: 'top_up',
        amount,
        currency: data.currency || 'KES',
        description: `Top-up via ${payment_method}`,
        status: 'completed',
        created_at: data.updated_at || data.created_at || new Date().toISOString(),
      };
    }

    return data;
  }

  /**
   * Make a payment from wallet
   */
  static async pay(amount: number, description: string, reference?: string): Promise<WalletTransaction> {
    const body: PayRequest = { amount, description };
    if (reference) {
      body.reference = reference;
    }

    const response = await ApiClient.post<WalletTransaction>('/wallet/pay', body);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Payment failed');
    }

    return response.data;
  }

  /**
   * Transfer funds to another user
   */
  static async transfer(
    recipient_email: string,
    amount: number,
    description?: string
  ): Promise<WalletTransaction> {
    const body: TransferRequest = { recipient_email, amount };
    if (description) {
      body.description = description;
    }

    const response = await ApiClient.post<WalletTransaction>('/wallet/transfer', body);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Transfer failed');
    }

    return response.data;
  }

  /**
   * Get transaction history
   */
  static async getHistory(
    skip?: number,
    limit?: number,
    type?: string
  ): Promise<TransactionHistoryResponse> {
    const params = new URLSearchParams();
    if (skip !== undefined) params.append('skip', String(skip));
    if (limit !== undefined) params.append('limit', String(limit));
    // Backend uses 'transaction_type' not 'type'
    if (type) params.append('transaction_type', type);

    const query = params.toString();
    const endpoint = `/wallet/history${query ? `?${query}` : ''}`;

    const response = await ApiClient.get<any>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch transaction history');
    }

    // Backend returns { items, total, skip, limit } — normalize to { transactions, total, skip, limit }
    const data = response.data;
    return {
      transactions: data.transactions || data.items || [],
      total: data.total || 0,
      skip: data.skip ?? 0,
      limit: data.limit ?? 20,
    };
  }
}
