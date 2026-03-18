import { create } from 'zustand';
import { NotificationsService, Notification, NotificationPreferences } from '../services/notifications';

interface NotificationsState {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;
  preferences: NotificationPreferences | null;

  // Actions
  fetchNotifications: (page?: number) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  updatePreferences: (prefs: Partial<NotificationPreferences>) => Promise<void>;
  getUnreadCount: () => Promise<void>;
  clearError: () => void;
  reset: () => void;
}

const ITEMS_PER_PAGE = 20;

export const useNotificationsStore = create<NotificationsState>()((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,
  error: null,
  preferences: null,

  fetchNotifications: async (page = 0) => {
    try {
      set({ isLoading: true, error: null });
      const data = await NotificationsService.listNotifications(page, ITEMS_PER_PAGE);
      const items = data.notifications || [];
      if (page === 0) {
        set({ notifications: items, isLoading: false });
      } else {
        set((state) => ({
          notifications: [...state.notifications, ...items],
          isLoading: false,
        }));
      }
      // Also refresh unread count
      get().getUnreadCount();
    } catch (error: any) {
      set({ error: error.message || 'Failed to fetch notifications', isLoading: false });
    }
  },

  markAsRead: async (id) => {
    try {
      await NotificationsService.markAsRead(id);
      set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === id ? { ...n, read: true } : n
        ),
        unreadCount: Math.max(0, state.unreadCount - 1),
      }));
    } catch (error: any) {
      set({ error: error.message || 'Failed to mark as read' });
    }
  },

  markAllRead: async () => {
    try {
      await NotificationsService.markAllAsRead();
      set((state) => ({
        notifications: state.notifications.map((n) => ({ ...n, read: true })),
        unreadCount: 0,
      }));
    } catch (error: any) {
      set({ error: error.message || 'Failed to mark all as read' });
    }
  },

  deleteNotification: async (id) => {
    try {
      await NotificationsService.deleteNotification(id);
      set((state) => {
        const target = state.notifications.find((n) => n.id === id);
        const wasUnread = target && !target.read;
        return {
          notifications: state.notifications.filter((n) => n.id !== id),
          unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
        };
      });
    } catch (error: any) {
      set({ error: error.message || 'Failed to delete notification' });
    }
  },

  clearAllNotifications: async () => {
    try {
      await NotificationsService.deleteAllNotifications();
      set({ notifications: [], unreadCount: 0 });
    } catch (error: any) {
      set({ error: error.message || 'Failed to clear notifications' });
    }
  },

  updatePreferences: async (prefs) => {
    try {
      const updated = await NotificationsService.updatePreferences(prefs);
      set({ preferences: updated });
    } catch (error: any) {
      set({ error: error.message || 'Failed to update preferences' });
    }
  },

  getUnreadCount: async () => {
    try {
      const data = await NotificationsService.getUnreadCount();
      set({ unreadCount: data.count });
    } catch (error: any) {
      // Silently fail for count checks
      console.warn('Failed to fetch unread count:', error.message);
    }
  },

  clearError: () => set({ error: null }),

  reset: () =>
    set({
      notifications: [],
      unreadCount: 0,
      isLoading: false,
      error: null,
      preferences: null,
    }),
}));
