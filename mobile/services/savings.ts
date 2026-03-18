import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  currency: string;
  target_date?: string;
  icon?: string;
  status: 'active' | 'completed' | 'cancelled';
  progress_percentage: number;
  created_at: string;
  updated_at: string;
}

export interface SavingsTransaction {
  id: string;
  goal_id: string;
  type: 'deposit' | 'withdrawal';
  amount: number;
  balance_after: number;
  created_at: string;
}

export interface CreateGoalRequest {
  name: string;
  target_amount: number;
  target_date?: string;
  icon?: string;
}

export interface SavingsGoalListResponse {
  goals: SavingsGoal[];
  total: number;
  skip: number;
  limit: number;
}

export interface SavingsTransactionListResponse {
  transactions: SavingsTransaction[];
  total: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class SavingsService {
  /**
   * List all savings goals
   */
  static async listGoals(skip?: number, limit?: number): Promise<SavingsGoalListResponse> {
    const params = new URLSearchParams();
    if (skip !== undefined) params.append('skip', String(skip));
    if (limit !== undefined) params.append('limit', String(limit));

    const query = params.toString();
    const endpoint = `/savings${query ? `?${query}` : ''}`;

    const response = await ApiClient.get<any>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch savings goals');
    }

    // Backend returns { items, total, skip, limit } — normalize to { goals, total, skip, limit }
    const data = response.data;
    return {
      goals: data.goals || data.items || [],
      total: data.total || 0,
      skip: data.skip ?? 0,
      limit: data.limit ?? 20,
    };
  }

  /**
   * Get a single savings goal by ID
   */
  static async getGoal(id: string): Promise<SavingsGoal> {
    const response = await ApiClient.get<SavingsGoal>(`/savings/${id}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch savings goal');
    }

    return response.data;
  }

  /**
   * Create a new savings goal
   */
  static async createGoal(data: CreateGoalRequest): Promise<SavingsGoal> {
    const response = await ApiClient.post<SavingsGoal>('/savings', data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to create savings goal');
    }

    return response.data;
  }

  /**
   * Deposit funds into a savings goal
   */
  static async deposit(goalId: string, amount: number): Promise<SavingsTransaction> {
    const response = await ApiClient.post<SavingsTransaction>(
      `/savings/${goalId}/deposit?amount=${amount}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Deposit failed');
    }

    return response.data;
  }

  /**
   * Withdraw funds from a savings goal
   */
  static async withdraw(goalId: string, amount: number): Promise<SavingsTransaction> {
    const response = await ApiClient.post<SavingsTransaction>(
      `/savings/${goalId}/withdrawal?amount=${amount}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Withdrawal failed');
    }

    return response.data;
  }

  /**
   * Get transactions for a savings goal
   */
  static async getTransactions(goalId: string): Promise<SavingsTransactionListResponse> {
    const response = await ApiClient.get<any>(
      `/savings/${goalId}/transactions`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch transactions');
    }

    // Backend returns list[TransactionResponse] directly (array)
    const data = response.data;
    const transactions = Array.isArray(data) ? data : (data.transactions || data.items || []);
    return {
      transactions,
      total: transactions.length,
    };
  }
}
