import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface BuddyRequest {
  id: string;
  user_id: string;
  destination_id?: string;
  budget_min: number;
  budget_max: number;
  interests?: string;
  max_group: number;
  description?: string;
  status: string;
}

export interface BuddyMatch {
  id: string;
  request_id: string;
  matched_user_id: string;
  match_score: number;
  status: string;
  // Enriched fields from UI
  user_name?: string;
  user_avatar?: string;
  destination_name?: string;
  travel_dates?: string;
}

export interface CreateBuddyRequest {
  destination_id?: string;
  date_start?: string;
  date_end?: string;
  budget_min?: number;
  budget_max?: number;
  interests?: string;
  max_group?: number;
  description?: string;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class BuddiesService {
  /**
   * Find potential travel buddies. Optionally filter by destination.
   */
  static async findBuddies(destinationId?: string): Promise<BuddyRequest[]> {
    const params = new URLSearchParams();
    params.append('page', '1');
    params.append('limit', '20');

    const endpoint = `/buddies?${params.toString()}`;
    const response = await ApiClient.get<{ items: BuddyRequest[] }>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to find buddies');
    }

    const items = (response.data as any).items || response.data || [];
    const buddies = Array.isArray(items) ? items : [];

    if (destinationId) {
      return buddies.filter((b) => b.destination_id === destinationId);
    }
    return buddies;
  }

  /**
   * Send a buddy request (create a new buddy request posting).
   */
  static async sendRequest(data: CreateBuddyRequest): Promise<{ id: string; status: string; message: string }> {
    const response = await ApiClient.post<{ id: string; status: string; message: string }>(
      '/buddies',
      data
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to send buddy request');
    }

    return response.data;
  }

  /**
   * Get current user's buddy matches (accepted connections).
   */
  static async getMyBuddies(): Promise<BuddyMatch[]> {
    const response = await ApiClient.get<{ items: BuddyMatch[] }>('/buddies/matches');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to get buddies');
    }

    const items = (response.data as any).items || response.data || [];
    return Array.isArray(items) ? items : [];
  }

  /**
   * Accept a buddy match request.
   */
  static async acceptRequest(matchId: string): Promise<{ message: string }> {
    const response = await ApiClient.post<{ message: string }>(
      `/buddies/matches/${matchId}/accept`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to accept request');
    }

    return response.data;
  }

  /**
   * Decline a buddy match request.
   */
  static async declineRequest(matchId: string): Promise<{ message: string }> {
    const response = await ApiClient.post<{ message: string }>(
      `/buddies/matches/${matchId}/decline`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to decline request');
    }

    return response.data;
  }

  /**
   * Get current user's own buddy requests.
   */
  static async getMyRequests(): Promise<BuddyRequest[]> {
    const response = await ApiClient.get<{ items: BuddyRequest[] }>('/buddies/my-requests');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to get requests');
    }

    const items = (response.data as any).items || response.data || [];
    return Array.isArray(items) ? items : [];
  }

  /**
   * Cancel a buddy request.
   */
  static async cancelRequest(requestId: string): Promise<{ message: string }> {
    const response = await ApiClient.delete<{ message: string }>(
      `/buddies/${requestId}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to cancel request');
    }

    return response.data;
  }
}
