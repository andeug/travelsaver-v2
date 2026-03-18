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
    const response = await ApiClient.get<NotificationListResponse>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch notifications');
    }

    return response.data;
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
    const response = await ApiClient.patch(`/notifications/${id}/read`);

    if (!response.success) {
      throw new Error(response.error || 'Failed to mark notification as read');
    }
  }

  /**
   * Mark all notifications as read
   */
  static async markAllAsRead(): Promise<void> {
    const response = await ApiClient.post('/notifications/read-all');

    if (!response.success) {
      throw new Error(response.error || 'Failed to mark all as read');
    }
  }

  /**
   * Get notification preferences
   */
  static async getPreferences(): Promise<NotificationPreferences> {
    const response = await ApiClient.get<NotificationPreferences>('/notifications/preferences');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch preferences');
    }

    return response.data;
  }

  /**
   * Update notification preferences
   */
  static async updatePreferences(
    prefs: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const response = await ApiClient.put<NotificationPreferences>(
      '/notifications/preferences',
      prefs
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to update preferences');
    }

    return response.data;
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
    const response = await ApiClient.delete('/notifications/all');

    if (!response.success) {
      throw new Error(response.error || 'Failed to delete all notifications');
    }
  }

  /**
   * Register device push token
   */
  static async registerPushToken(token: string): Promise<void> {
    const response = await ApiClient.post('/notifications/push-token', {
      token,
      platform: 'expo',
    });

    if (!response.success) {
      throw new Error(response.error || 'Failed to register push token');
    }
  }
}
