import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ReferralCode {
  code: string;
  user_id: string;
  created_at: string;
}

export interface ReferralStats {
  total_invites_sent: number;
  successful_referrals: number;
  total_earned: number;
  pending_referrals: number;
}

export interface ReferredFriend {
  id: string;
  name: string;
  email: string;
  status: 'pending' | 'joined';
  referred_at: string;
  reward_earned: number;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  referral_count: number;
  total_earned: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class ReferralService {
  /**
   * Get user's referral code
   */
  static async getCode(): Promise<ReferralCode> {
    const response = await ApiClient.get<ReferralCode>('/referrals/code');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch referral code');
    }

    return response.data;
  }

  /**
   * Get referral stats
   */
  static async getStats(): Promise<ReferralStats> {
    const response = await ApiClient.get<ReferralStats>('/referrals/stats');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch referral stats');
    }

    return response.data;
  }

  /**
   * Get referral leaderboard
   */
  static async getLeaderboard(limit = 10): Promise<LeaderboardEntry[]> {
    const response = await ApiClient.get<{ leaderboard: LeaderboardEntry[] }>(
      `/referrals/leaderboard?limit=${limit}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch leaderboard');
    }

    return response.data.leaderboard;
  }

  /**
   * Get list of referred friends
   */
  static async getReferredFriends(): Promise<ReferredFriend[]> {
    const response = await ApiClient.get<{ friends: ReferredFriend[] }>('/referrals/friends');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch referred friends');
    }

    return response.data.friends;
  }

  /**
   * Apply a referral code to the current user's account
   */
  static async applyCode(code: string): Promise<{ success: boolean; message: string }> {
    const response = await ApiClient.post<{ success: boolean; message: string }>(
      '/referrals/apply',
      { code }
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to apply referral code');
    }

    return response.data;
  }

  /**
   * Record that a share was sent (for tracking invites sent)
   */
  static async shareCode(): Promise<void> {
    await ApiClient.post('/referrals/share');
  }
}
