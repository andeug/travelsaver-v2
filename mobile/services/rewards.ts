import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface Tier {
  id: string;
  name: string;
  level: number;
  min_savings: number;
  cashback_rate: number;
  points_multiplier: number;
  benefits: string | null;
  color: string;
  icon: string | null;
  is_active: boolean;
}

export interface Reward {
  id: string;
  name: string;
  description: string | null;
  points_cost: number;
  reward_type: string;
  value: number;
  min_tier: string;
  quantity_available: number;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface UserReward {
  id: string;
  user_id: string;
  reward_id: string;
  redeemed_at: string;
  is_used: boolean;
  used_at: string | null;
  code: string | null;
}

export interface PointsBalance {
  points_balance: number;
  tier: string;
  total_savings: number;
}

export interface Badge {
  id: string;
  badge_type: string;
  earned_at: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  xp: number;
  level: string;
  streak: number;
}

export interface GamificationStats {
  streak_weeks: number;
  longest_streak: number;
  xp_total: number;
  level: string;
  badge_count: number;
}

export interface RewardsListResponse {
  total: number;
  skip: number;
  limit: number;
  items: Reward[];
}

export interface UserRewardsListResponse {
  total: number;
  skip: number;
  limit: number;
  items: UserReward[];
}

// ── Service ─────────────────────────────────────────────────────────────────

export class RewardsService {
  /**
   * Get all reward tiers
   */
  static async getTiers(): Promise<Tier[]> {
    const response = await ApiClient.get<any>('/rewards/tiers');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch tiers');
    }

    // Backend returns array directly
    const data = response.data;
    return Array.isArray(data) ? data : (data.items || []);
  }

  /**
   * Get current user's redeemed rewards
   */
  static async getMyRewards(skip = 0, limit = 20): Promise<UserRewardsListResponse> {
    const response = await ApiClient.get<UserRewardsListResponse>(
      `/rewards/my-rewards?skip=${skip}&limit=${limit}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch my rewards');
    }

    return response.data;
  }

  /**
   * Get user's points balance
   */
  static async getPointsBalance(): Promise<PointsBalance> {
    const response = await ApiClient.get<PointsBalance>('/rewards/balance');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch points balance');
    }

    return response.data;
  }

  /**
   * List available rewards
   */
  static async listRewards(skip = 0, limit = 20): Promise<RewardsListResponse> {
    const response = await ApiClient.get<RewardsListResponse>(
      `/rewards?skip=${skip}&limit=${limit}&available_only=true`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch rewards');
    }

    return response.data;
  }

  /**
   * Redeem a reward using points
   */
  static async redeemReward(rewardId: string): Promise<UserReward> {
    const response = await ApiClient.post<UserReward>(`/rewards/redeem/${rewardId}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to redeem reward');
    }

    return response.data;
  }

  /**
   * Get user's badges
   */
  static async getBadges(): Promise<Badge[]> {
    const response = await ApiClient.get<{ badges: Badge[] }>('/gamification/badges');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch badges');
    }

    return response.data.badges;
  }

  /**
   * Get leaderboard
   */
  static async getLeaderboard(limit = 5): Promise<LeaderboardEntry[]> {
    const response = await ApiClient.get<{ leaderboard: LeaderboardEntry[] }>(
      `/gamification/leaderboard?limit=${limit}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch leaderboard');
    }

    return response.data.leaderboard;
  }

  /**
   * Get user's gamification stats
   */
  static async getMyStats(): Promise<GamificationStats> {
    const response = await ApiClient.get<GamificationStats>('/gamification/my-stats');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch stats');
    }

    return response.data;
  }
}
