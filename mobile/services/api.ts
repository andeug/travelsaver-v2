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

export class ApiClient {
  private static baseURL = API_CONFIG.BASE_URL;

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
      const headers = await this.getAuthHeader();

      const fetchConfig: RequestInit = {
        method: config.method || 'GET',
        headers: { ...headers, ...config.headers },
        timeout: config.timeout || API_CONFIG.TIMEOUT,
      };

      if (config.body) {
        fetchConfig.body = JSON.stringify(config.body);
      }

      const response = await fetch(url, fetchConfig);

      // Handle token expiration
      if (response.status === 401) {
        console.warn('Token expired, attempting refresh');
        const refreshed = await this.refreshToken();
        if (refreshed && attempt < 2) {
          // Retry request with new token
          return this.request<T>(endpoint, config, attempt + 1);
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
        return {
          success: false,
          error: data?.error || data?.message || 'Request failed',
          data,
        };
      }

      return {
        success: true,
        data: data.data || data,
      };
    } catch (error: any) {
      // Retry on network error
      if (attempt < API_CONFIG.RETRY_ATTEMPTS) {
        await new Promise(resolve =>
          setTimeout(resolve, API_CONFIG.RETRY_DELAY * attempt)
        );
        return this.request<T>(endpoint, config, attempt + 1);
      }

      return {
        success: false,
        error: error.message || 'Network error',
      };
    }
  }

  /**
   * Refresh authentication token
   */
  private static async refreshToken(): Promise<boolean> {
    try {
      const refreshToken = await StorageService.getSecure('refresh_token');

      if (!refreshToken) {
        return false;
      }

      const response = await fetch(`${this.baseURL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        await StorageService.clearAll();
        return false;
      }

      const data = await response.json();

      if (data.token) {
        await StorageService.setSecure('auth_token', data.token);
        return true;
      }

      return false;
    } catch (error) {
      console.error('Token refresh failed:', error);
      return false;
    }
  }
}
