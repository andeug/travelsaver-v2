import { ApiClient } from './api';
import { StorageService } from './storage';

/** Error categories for callers to distinguish failure types */
export type AuthErrorCategory = 'network' | 'auth' | 'server' | 'unknown';

export class AuthError extends Error {
  category: AuthErrorCategory;

  constructor(message: string, category: AuthErrorCategory) {
    super(message);
    this.name = 'AuthError';
    this.category = category;
  }
}

/**
 * Classify an error into a category for consistent handling.
 */
function categorizeError(error: any): AuthError {
  const message = error?.message || String(error);

  // Network / connectivity issues
  if (
    message.includes('Network request failed') ||
    message.includes('timeout') ||
    message.includes('ERR_NETWORK') ||
    message.includes('Failed to fetch') ||
    message.includes('ECONNREFUSED')
  ) {
    return new AuthError(
      'Unable to reach the server. Please check your internet connection and try again.',
      'network',
    );
  }

  // Authentication / authorization failures
  if (
    message.includes('401') ||
    message.includes('403') ||
    message.includes('Unauthorized') ||
    message.includes('Invalid credentials') ||
    message.includes('Session expired') ||
    message.includes('token')
  ) {
    return new AuthError(message, 'auth');
  }

  // Server-side errors (5xx)
  if (
    message.includes('500') ||
    message.includes('502') ||
    message.includes('503') ||
    message.includes('Internal Server Error') ||
    message.includes('Service Unavailable')
  ) {
    return new AuthError(
      'The server encountered an error. Please try again later.',
      'server',
    );
  }

  return new AuthError(message, 'unknown');
}

export interface User {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  totalSavings: number;
  tripsCount: number;
  points: number;
  preferences?: {
    travelTypes: string[];
    budgetRange: [number, number];
  };
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user?: User;
}

export interface TwoFactorResponse {
  requires_2fa: boolean;
  temp_token: string;
  method: string;
}

export class TwoFactorRequiredError extends Error {
  tempToken: string;
  method: string;
  constructor(tempToken: string, method: string) {
    super('Two-factor authentication required');
    this.name = 'TwoFactorRequiredError';
    this.tempToken = tempToken;
    this.method = method;
  }
}

export interface LoginRequest {
  email: string;
  password: string;
  remember_me?: boolean;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  preferences?: {
    travelTypes: string[];
    budgetRange: [number, number];
  };
}

export class AuthService {
  /**
   * Login user
   */
  static async login(credentials: LoginRequest): Promise<AuthResponse | null> {
    try {
      const response = await ApiClient.post<AuthResponse>('/auth/login', { ...credentials, client_type: 'mobile' });

      if (!response.success || !response.data) {
        const errMsg = typeof response.error === 'string' ? response.error : JSON.stringify(response.error);
        throw new Error(errMsg || 'Login failed');
      }

      const data = response.data as any;

      // Check if 2FA is required
      if (data.requires_2fa) {
        throw new TwoFactorRequiredError(data.temp_token, data.method || 'totp');
      }

      // Store tokens first so /auth/me request is authenticated
      await StorageService.setSecure('auth_token', data.access_token);
      await StorageService.setSecure('refresh_token', data.refresh_token);

      // Fetch user profile from /auth/me since login only returns tokens
      let user: User = {
        id: '',
        email: credentials.email,
        name: credentials.email.split('@')[0],
        tier: 'bronze',
        totalSavings: 0,
        tripsCount: 0,
        points: 0,
      };

      try {
        const meResponse = await ApiClient.get<any>('/auth/me');
        if (meResponse.success && meResponse.data) {
          const me = meResponse.data;
          user = {
            id: me.id || '',
            email: me.email || credentials.email,
            name: me.full_name
              || (me.first_name || me.last_name
                  ? `${me.first_name || ''} ${me.last_name || ''}`.trim()
                  : credentials.email.split('@')[0]),
            tier: me.tier || 'bronze',
            totalSavings: me.total_savings || 0,
            tripsCount: me.trips_count || 0,
            points: me.points_balance || me.points || 0,
          };
        }
      } catch (e) {
        console.warn('Failed to fetch user profile, using defaults');
      }

      await StorageService.setSecure('user_data', JSON.stringify(user));

      return { ...data, user };
    } catch (error) {
      if (error instanceof TwoFactorRequiredError) {
        throw error;
      }
      throw categorizeError(error);
    }
  }

  /**
   * Complete 2FA login with TOTP code
   */
  static async validate2FA(tempToken: string, code: string): Promise<AuthResponse | null> {
    try {
      const response = await ApiClient.post<AuthResponse>('/auth/2fa/validate', {
        temp_token: tempToken,
        code,
      });

      if (!response.success || !response.data) {
        const errMsg = typeof response.error === 'string' ? response.error : JSON.stringify(response.error);
        throw new Error(errMsg || '2FA verification failed');
      }

      const data = response.data;
      await StorageService.setSecure('auth_token', data.access_token);
      await StorageService.setSecure('refresh_token', data.refresh_token);

      // Fetch user profile
      let user: User = {
        id: '',
        email: '',
        name: '',
        tier: 'bronze',
        totalSavings: 0,
        tripsCount: 0,
        points: 0,
      };

      try {
        const meResponse = await ApiClient.get<any>('/auth/me');
        if (meResponse.success && meResponse.data) {
          const me = meResponse.data;
          user = {
            id: me.id || '',
            email: me.email || '',
            name: me.full_name
              || (me.first_name || me.last_name
                  ? `${me.first_name || ''} ${me.last_name || ''}`.trim()
                  : ''),
            tier: me.tier || 'bronze',
            totalSavings: me.total_savings || 0,
            tripsCount: me.trips_count || 0,
            points: me.points_balance || me.points || 0,
          };
        }
      } catch (e) {
        console.warn('Failed to fetch user profile after 2FA, using defaults');
      }

      await StorageService.setSecure('user_data', JSON.stringify(user));
      return { ...data, user };
    } catch (error) {
      throw categorizeError(error);
    }
  }

  /**
   * Register new user
   */
  static async register(data: RegisterRequest): Promise<AuthResponse | null> {
    try {
      // Backend register endpoint accepts { email, password, first_name, last_name }
      // Split name into first/last for the backend schema
      const nameParts = data.name.trim().split(' ');
      const first_name = nameParts[0] || data.name;
      const last_name = nameParts.slice(1).join(' ') || '';

      const response = await ApiClient.post<AuthResponse>('/auth/register', {
        email: data.email,
        password: data.password,
        first_name,
        last_name,
      });

      if (!response.success || !response.data) {
        throw new Error(response.error || 'Registration failed');
      }

      const { access_token, refresh_token } = response.data;

      // Store tokens first so /auth/me is authenticated
      await StorageService.setSecure('auth_token', access_token);
      await StorageService.setSecure('refresh_token', refresh_token);

      // Backend register returns only tokens — fetch profile
      let user: User = {
        id: '',
        email: data.email,
        name: data.name,
        tier: 'bronze',
        totalSavings: 0,
        tripsCount: 0,
        points: 0,
      };

      try {
        const meResponse = await ApiClient.get<any>('/auth/me');
        if (meResponse.success && meResponse.data) {
          const me = meResponse.data;
          user = {
            id: me.id || '',
            email: me.email || data.email,
            name: me.full_name
              || (me.first_name || me.last_name
                  ? `${me.first_name || ''} ${me.last_name || ''}`.trim()
                  : data.name),
            tier: me.tier || 'bronze',
            totalSavings: me.total_savings || 0,
            tripsCount: me.trips_count || 0,
            points: me.points_balance || me.points || 0,
          };
        }
      } catch (e) {
        console.warn('Failed to fetch user profile after register, using defaults');
      }

      await StorageService.setSecure('user_data', JSON.stringify(user));

      return { ...response.data, user };
    } catch (error) {
      throw categorizeError(error);
    }
  }

  /**
   * Refresh authentication token
   */
  static async refreshAuthToken(): Promise<boolean> {
    try {
      const refreshToken = await StorageService.getSecure('refresh_token');

      if (!refreshToken) {
        return false;
      }

      const response = await ApiClient.post<{ access_token: string; refresh_token: string }>(
        '/auth/refresh',
        { refresh_token: refreshToken }
      );

      if (!response.success || !response.data) {
        return false;
      }

      await StorageService.setSecure('auth_token', response.data.access_token);
      if (response.data.refresh_token) {
        await StorageService.setSecure('refresh_token', response.data.refresh_token);
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Logout user
   */
  static async logout(): Promise<void> {
    try {
      // Optionally notify backend of logout
      await ApiClient.post('/auth/logout', {});
    } catch {
      // Logout API failure is non-critical — still clear local data
    } finally {
      // Clear local storage
      await StorageService.clearAll();
    }
  }

  /**
   * Get current user from storage
   */
  static async getCurrentUser(): Promise<User | null> {
    try {
      const userData = await StorageService.getSecure('user_data');
      if (!userData) {
        return null;
      }
      return JSON.parse(userData);
    } catch {
      return null;
    }
  }

  /**
   * Check if user is authenticated
   */
  static async isAuthenticated(): Promise<boolean> {
    try {
      const token = await StorageService.getSecure('auth_token');
      return !!token;
    } catch {
      return false;
    }
  }

  /**
   * Password reset request
   */
  static async requestPasswordReset(email: string): Promise<boolean> {
    try {
      const response = await ApiClient.post('/auth/forgot-password', {
        email,
      });
      return response.success;
    } catch (error) {
      throw categorizeError(error);
    }
  }

  /**
   * Update profile
   */
  static async updateProfile(data: Record<string, any>): Promise<User | null> {
    try {
      const response = await ApiClient.put<any>('/users/me', data);

      if (!response.success || !response.data) {
        throw new Error(response.error || 'Profile update failed');
      }

      // Map backend response back to local User shape
      const d = response.data;
      const profile = d.profile || {};
      const updatedUser: User = {
        id: d.id || '',
        email: d.email || '',
        name: d.full_name || `${d.first_name || ''} ${d.last_name || ''}`.trim(),
        avatar: profile.avatar_url || d.avatar_url,
        tier: profile.tier || d.tier || 'bronze',
        totalSavings: profile.total_savings || d.total_savings || 0,
        tripsCount: d.trips_count || 0,
        points: profile.points_balance || d.points_balance || 0,
      };

      // Update cached user data
      await StorageService.setSecure(
        'user_data',
        JSON.stringify(updatedUser)
      );

      return updatedUser;
    } catch (error) {
      throw categorizeError(error);
    }
  }

  /**
   * Change password
   */
  static async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<boolean> {
    try {
      const response = await ApiClient.post('/auth/change-password', {
        old_password: currentPassword,
        new_password: newPassword,
      });
      return response.success;
    } catch (error) {
      throw categorizeError(error);
    }
  }

  /**
   * Get unified dashboard data (wallet, savings, bookings, tickets, etc.)
   */
  static async getDashboard(): Promise<any> {
    const response = await ApiClient.get<any>('/users/me/dashboard');
    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch dashboard');
    }
    return response.data;
  }
}
