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
    const response = await ApiClient.get<any>('/referrals/code');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch referral code');
    }

    // Backend returns { referral_code: "ABC123" } — normalize to { code, ... }
    const data = response.data;
    return {
      code: data.code || data.referral_code || '',
      user_id: data.user_id || '',
      created_at: data.created_at || new Date().toISOString(),
    };
  }

  /**
   * Get referral stats
   */
  static async getStats(): Promise<ReferralStats> {
    const response = await ApiClient.get<any>('/referrals/stats');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch referral stats');
    }

    // Backend returns { data: { ... } } — unwrap if nested
    const raw = response.data.data || response.data;
    return {
      total_invites_sent: raw.total_invites_sent ?? raw.invites_sent ?? 0,
      successful_referrals: raw.successful_referrals ?? raw.referrals ?? 0,
      total_earned: raw.total_earned ?? 0,
      pending_referrals: raw.pending_referrals ?? 0,
    };
  }

  /**
   * Get referral leaderboard
   */
  static async getLeaderboard(limit = 10): Promise<LeaderboardEntry[]> {
    const response = await ApiClient.get<any>(
      `/referrals/leaderboard?limit=${limit}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch leaderboard');
    }

    // Backend returns { data: [...] } — normalize
    const data = response.data;
    const items = data.leaderboard || data.data || data.items || [];
    return Array.isArray(items) ? items : [];
  }

  /**
   * Get list of referred friends
   * NOTE: Backend does not yet have /referrals/friends endpoint
   */
  static async getReferredFriends(): Promise<ReferredFriend[]> {
    try {
      const response = await ApiClient.get<any>('/referrals/friends');
      if (response.success && response.data) {
        const data = response.data;
        return data.friends || data.items || data.data || [];
      }
    } catch {
      // endpoint not implemented yet
    }
    return [];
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
   * NOTE: Backend does not yet have /referrals/share endpoint
   */
  static async shareCode(): Promise<void> {
    try {
      await ApiClient.post('/referrals/share');
    } catch {
      // endpoint not implemented yet — silently ignore
    }
  }
}
