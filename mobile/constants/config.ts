export const API_CONFIG = {
  BASE_URL: 'http://192.168.100.84:8000/api/v1',
  TIMEOUT: 30000,
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY: 1000,
};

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
