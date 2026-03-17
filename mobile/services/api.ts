import { API_CONFIG } from '../constants/config';
import { StorageService } from './storage';

interface RequestConfig {
  method?: string;
  headers?: Record<string, string>;
  body?: any;
  timeout?: number;
}

interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Event emitter for auth state changes (e.g. forced logout)
type AuthEventListener = () => void;
const authListeners: AuthEventListener[] = [];

export class ApiClient {
  private static baseURL = API_CONFIG.BASE_URL;
  private static isRefreshing = false;
  private static refreshPromise: Promise<boolean> | null = null;

  /**
   * Subscribe to forced-logout events (called when refresh fails)
   */
  static onForceLogout(listener: AuthEventListener): () => void {
    authListeners.push(listener);
    return () => {
      const idx = authListeners.indexOf(listener);
      if (idx >= 0) authListeners.splice(idx, 1);
    };
  }

  private static emitForceLogout() {
    authListeners.forEach((fn) => fn());
  }

  /**
   * Get authorization header with token
   */
  private static async getAuthHeader(): Promise<Record<string, string>> {
    const token = await StorageService.getSecure('auth_token');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return headers;
  }

  /**
   * Make a GET request
   */
  static async get<T = any>(
    endpoint: string,
    config?: RequestConfig
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...config, method: 'GET' });
  }

  /**
   * Make a POST request
   */
  static async post<T = any>(
    endpoint: string,
    body?: any,
    config?: RequestConfig
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...config,
      method: 'POST',
      body,
    });
  }

  /**
   * Make a PUT request
   */
  static async put<T = any>(
    endpoint: string,
    body?: any,
    config?: RequestConfig
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...config,
      method: 'PUT',
      body,
    });
  }

  /**
   * Make a PATCH request
   */
  static async patch<T = any>(
    endpoint: string,
    body?: any,
    config?: RequestConfig
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...config,
      method: 'PATCH',
      body,
    });
  }

  /**
   * Make a DELETE request
   */
  static async delete<T = any>(
    endpoint: string,
    config?: RequestConfig
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...config, method: 'DELETE' });
  }

  /**
   * Core request method with retry logic
   */
  private static async request<T = any>(
    endpoint: string,
    config: RequestConfig = {},
    attempt = 1
  ): Promise<ApiResponse<T>> {
    try {
      const url = `${this.baseURL}${endpoint}`;
      if (__DEV__) {
        console.log(`[API] ${config.method || 'GET'} ${url}`);
      }
      const headers = await this.getAuthHeader();

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), config.timeout || API_CONFIG.TIMEOUT);

      const fetchConfig: RequestInit = {
        method: config.method || 'GET',
        headers: { ...headers, ...config.headers },
        signal: controller.signal,
      };

      if (config.body) {
        fetchConfig.body = JSON.stringify(config.body);
      }

      const response = await fetch(url, fetchConfig);
      clearTimeout(timeoutId);

      // Handle token expiration — try refresh once
      if (response.status === 401 && attempt < 2) {
        // Skip refresh for auth endpoints themselves
        if (!endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
          console.warn('Token expired, attempting refresh');
          const refreshed = await this.refreshToken();
          if (refreshed) {
            return this.request<T>(endpoint, config, attempt + 1);
          }
          // Refresh failed → force logout
          this.emitForceLogout();
          return { success: false, error: 'Session expired. Please sign in again.' };
        }
      }

      let data: any;
      const contentType = response.headers.get('content-type');

      if (contentType?.includes('application/json')) {
        data = await response.json();
      } else {
        data = await response.text();
      }

      if (!response.ok) {
        // FastAPI detail can be a string or array of validation errors
        let errorMsg = 'Request failed';
        if (typeof data?.detail === 'string') {
          errorMsg = data.detail;
        } else if (Array.isArray(data?.detail)) {
          errorMsg = data.detail.map((e: any) => e.msg || JSON.stringify(e)).join('; ');
        } else if (typeof data?.error === 'string') {
          errorMsg = data.error;
        } else if (typeof data?.message === 'string') {
          errorMsg = data.message;
        }
        return {
          success: false,
          error: errorMsg,
          data,
        };
      }

      return {
        success: true,
        data: data.data || data,
      };
    } catch (error: any) {
      // Retry on network error (not auth errors)
      if (attempt < API_CONFIG.RETRY_ATTEMPTS && error.name !== 'AbortError') {
        await new Promise(resolve =>
          setTimeout(resolve, API_CONFIG.RETRY_DELAY * attempt)
        );
        return this.request<T>(endpoint, config, attempt + 1);
      }

      return {
        success: false,
        error: error.name === 'AbortError' ? 'Request timed out' : (error.message || 'Network error'),
      };
    }
  }

  /**
   * Refresh authentication token — deduplicated so concurrent 401s
   * only trigger one refresh call.
   */
  private static async refreshToken(): Promise<boolean> {
    // If already refreshing, wait for the existing promise
    if (this.isRefreshing && this.refreshPromise) {
      return this.refreshPromise;
    }

    this.isRefreshing = true;
    this.refreshPromise = this._doRefresh();

    try {
      return await this.refreshPromise;
    } finally {
      this.isRefreshing = false;
      this.refreshPromise = null;
    }
  }

  private static async _doRefresh(): Promise<boolean> {
    try {
      const refreshToken = await StorageService.getSecure('refresh_token');

      if (!refreshToken) {
        console.warn('No refresh token available');
        return false;
      }

      const response = await fetch(`${this.baseURL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (!response.ok) {
        console.warn('Refresh token rejected by server');
        return false;
      }

      const data = await response.json();

      if (data.access_token) {
        await StorageService.setSecure('auth_token', data.access_token);
        // Also store the new refresh token if provided
        if (data.refresh_token) {
          await StorageService.setSecure('refresh_token', data.refresh_token);
        }
        return true;
      }

      return false;
    } catch (error) {
      console.error('Token refresh failed:', error);
      return false;
    }
  }
}
