import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * Determine the API base URL based on environment.
 *
 * Priority:
 * 1. Expo extra config (app.json / app.config.js → extra.apiUrl)
 * 2. Environment-specific defaults
 * 3. Fallback URLs tried in order
 */
function resolveBaseUrl(): string {
  // 1. Explicit config from app.json extra
  const expoExtra = Constants.expoConfig?.extra?.apiUrl as string | undefined;
  if (expoExtra) return expoExtra;

  // 2. __DEV__ mode — local development
  if (__DEV__) {
    // On Android emulator, 10.0.2.2 maps to host loopback.
    // On iOS simulator, localhost works directly.
    // On physical device over same Wi-Fi, the Expo debuggerHost gives the LAN IP.
    const debuggerHost = Constants.expoConfig?.hostUri ?? '';
    const lanIp = debuggerHost.split(':')[0];

    if (__DEV__) {
      console.log('[Config] debuggerHost:', debuggerHost, 'lanIp:', lanIp);
    }

    if (Platform.OS === 'android') {
      // Android emulator uses 10.0.2.2 for host machine
      return lanIp ? `http://${lanIp}:8000/api/v1` : 'http://10.0.2.2:8000/api/v1';
    }

    // iOS simulator or physical device
    return lanIp ? `http://${lanIp}:8000/api/v1` : 'http://localhost:8000/api/v1';
  }

  // 3. Production URL
  return 'https://api.travelsaver.app/api/v1';
}

/** Ordered list of fallback URLs to try when the primary is unreachable. */
export const API_FALLBACK_URLS: string[] = __DEV__
  ? [
      'http://localhost:8000/api/v1',
      'http://10.0.2.2:8000/api/v1',     // Android emulator
      'http://192.168.1.1:8000/api/v1',   // Common LAN gateway
    ]
  : [
      'https://api.travelsaver.app/api/v1',
      'https://api-backup.travelsaver.app/api/v1',
    ];

export const API_CONFIG = {
  BASE_URL: resolveBaseUrl(),
  TIMEOUT: 10000,
  RETRY_ATTEMPTS: 2,
  RETRY_DELAY: 1000,
};

/**
 * Derive the WebSocket base URL from the HTTP base URL.
 * http:// -> ws://, https:// -> wss://
 * Strips the /api/v1 suffix.
 */
export function getWsBaseUrl(): string {
  const httpUrl = API_CONFIG.BASE_URL;
  const wsUrl = httpUrl.replace(/^http/, 'ws').replace(/\/api\/v1$/, '');
  return wsUrl;
}

export const APP_CONFIG = {
  APP_NAME: 'TravelSaver',
  VERSION: '1.0.0',
  SCHEME: 'travelsaver',
};

export const AUTH_CONFIG = {
  TOKEN_REFRESH_THRESHOLD: 5 * 60 * 1000, // 5 minutes before expiry
  TOKEN_STORAGE_KEY: 'auth_token',
  REFRESH_TOKEN_STORAGE_KEY: 'refresh_token',
  USER_STORAGE_KEY: 'user_data',
};

export const FEATURES = {
  ENABLE_SOCIAL_LOGIN: true,
  ENABLE_BIOMETRIC: true,
  ENABLE_AI_PLANNER: true,
  ENABLE_LIVE_CHAT: true,
  ENABLE_GUIDES: true,
};

export const LIMITS = {
  MAX_PHOTO_SIZE: 5 * 1024 * 1024, // 5MB
  MAX_UPLOAD_COUNT: 10,
  MIN_PASSWORD_LENGTH: 8,
  SESSION_TIMEOUT: 30 * 60 * 1000, // 30 minutes
};

export const URLS = {
  FORGOT_PASSWORD: 'https://travelsaver.local/forgot-password',
  TERMS_OF_SERVICE: 'https://travelsaver.local/terms',
  PRIVACY_POLICY: 'https://travelsaver.local/privacy',
  SUPPORT: 'https://travelsaver.local/support',
};
