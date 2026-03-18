import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface Notification {
  id: string;
  user_id: string;
  type: 'booking' | 'wallet' | 'savings' | 'reward' | 'system' | 'community' | 'promo';
  title: string;
  body: string;
  data?: Record<string, any>;
  read: boolean;
  created_at: string;
}

export interface NotificationListResponse {
  notifications: Notification[];
  total: number;
  page: number;
  limit: number;
}

export interface UnreadCountResponse {
  count: number;
}

export interface NotificationPreferences {
  push_enabled: boolean;
  email_enabled: boolean;
  booking_updates: boolean;
  wallet_updates: boolean;
  savings_reminders: boolean;
  promotions: boolean;
  community_updates: boolean;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class NotificationsService {
  /**
   * List notifications with pagination
   */
  static async listNotifications(
    page = 0,
    limit = 20
  ): Promise<NotificationListResponse> {
    const params = new URLSearchParams();
    params.append('skip', String(page * limit));
    params.append('limit', String(limit));

    const endpoint = `/notifications?${params.toString()}`;
    const response = await ApiClient.get<any>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch notifications');
    }

    // Backend returns { items, total, skip, limit } — normalize
    const data = response.data;
    return {
      notifications: data.notifications || data.items || [],
      total: data.total || 0,
      page,
      limit: data.limit || limit,
    };
  }

  /**
   * Get unread notification count
   */
  static async getUnreadCount(): Promise<UnreadCountResponse> {
    try {
      const response = await ApiClient.get<UnreadCountResponse>('/notifications/unread-count');
      if (!response.success || !response.data) {
        return { count: 0 };
      }
      const data = response.data as any;
      return { count: data.count || data.unread_count || 0 };
    } catch {
      return { count: 0 };
    }
  }

  /**
   * Mark a single notification as read
   */
  static async markAsRead(id: string): Promise<void> {
    // Backend uses PUT, not PATCH
    const response = await ApiClient.put(`/notifications/${id}/read`);

    if (!response.success) {
      throw new Error(response.error || 'Failed to mark notification as read');
    }
  }

  /**
   * Mark all notifications as read
   */
  static async markAllAsRead(): Promise<void> {
    // Backend uses PUT, not POST
    const response = await ApiClient.put('/notifications/read-all');

    if (!response.success) {
      throw new Error(response.error || 'Failed to mark all as read');
    }
  }

  /**
   * Get notification preferences
   */
  static async getPreferences(): Promise<NotificationPreferences> {
    // NOTE: Backend preferences endpoint is not yet implemented; return defaults
    try {
      const response = await ApiClient.get<NotificationPreferences>('/notifications/preferences');
      if (response.success && response.data) {
        return response.data;
      }
    } catch {
      // ignore
    }
    // Return sensible defaults when backend doesn't support preferences yet
    return {
      push_enabled: true,
      email_enabled: true,
      booking_updates: true,
      wallet_updates: true,
      savings_reminders: true,
      promotions: true,
      community_updates: true,
    };
  }

  /**
   * Update notification preferences
   */
  static async updatePreferences(
    prefs: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    // NOTE: Backend preferences endpoint is not yet implemented
    try {
      const response = await ApiClient.put<NotificationPreferences>(
        '/notifications/preferences',
        prefs
      );
      if (response.success && response.data) {
        return response.data;
      }
    } catch {
      // ignore
    }
    // Return merged defaults when backend doesn't support preferences yet
    return {
      push_enabled: true,
      email_enabled: true,
      booking_updates: true,
      wallet_updates: true,
      savings_reminders: true,
      promotions: true,
      community_updates: true,
      ...prefs,
    };
  }

  /**
   * Delete a single notification
   */
  static async deleteNotification(id: string): Promise<void> {
    const response = await ApiClient.delete(`/notifications/${id}`);

    if (!response.success) {
      throw new Error(response.error || 'Failed to delete notification');
    }
  }

  /**
   * Delete all notifications
   */
  static async deleteAllNotifications(): Promise<void> {
    // Backend uses DELETE /notifications (root), not /notifications/all
    const response = await ApiClient.delete('/notifications');

    if (!response.success) {
      throw new Error(response.error || 'Failed to delete all notifications');
    }
  }

  /**
   * Register device push token
   */
  static async registerPushToken(token: string): Promise<void> {
    // NOTE: Backend push-token endpoint is not yet implemented; fire-and-forget
    try {
      const response = await ApiClient.post('/notifications/push-token', {
        token,
        platform: 'expo',
      });
      // Silently ignore if endpoint doesn't exist yet
      if (!response.success) {
        console.warn('Push token registration not available on backend');
      }
    } catch {
      console.warn('Push token registration not available on backend');
    }
  }
}
