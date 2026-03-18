/**
 * Social authentication service for Google and Apple Sign-In.
 *
 * Uses expo-auth-session for Google OAuth and expo-apple-authentication
 * for native Apple Sign-In. Both flows return an id_token that is sent
 * to the backend /auth/social endpoint for verification and JWT issuance.
 */
import * as Google from 'expo-auth-session/providers/google';
import { type AuthSessionResult } from 'expo-auth-session';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { ApiClient } from './api';
import { StorageService } from './storage';
import { AuthResponse, User } from './auth';

// Complete any pending auth sessions (required for web-based OAuth redirects)
WebBrowser.maybeCompleteAuthSession();

// TODO: Replace with real client IDs from Google Cloud Console
const GOOGLE_CLIENT_ID = 'YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com';
const GOOGLE_IOS_CLIENT_ID = 'YOUR_GOOGLE_IOS_CLIENT_ID.apps.googleusercontent.com';
const GOOGLE_ANDROID_CLIENT_ID = 'YOUR_GOOGLE_ANDROID_CLIENT_ID.apps.googleusercontent.com';

export interface SocialAuthResult {
  provider: 'google' | 'apple';
  idToken: string;
  name?: string;
  email?: string;
}

interface SocialLoginBackendResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

/**
 * Returns the Google auth request config for use with useIdTokenAuthRequest hook.
 * Must be called at the top level of a component (it's a React hook wrapper).
 * Uses useIdTokenAuthRequest so the response includes an id_token directly.
 */
export function useGoogleAuth() {
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: GOOGLE_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID,
  });

  return {
    request: request as { url: string } | null,
    response,
    promptAsync,
  };
}

/**
 * Extract the id_token from a successful Google auth response.
 * When using useIdTokenAuthRequest, the id_token is in response.params.id_token.
 * Returns null if the response is not a success or lacks a token.
 */
export function extractGoogleToken(
  response: AuthSessionResult | null
): SocialAuthResult | null {
  if (response?.type !== 'success') {
    return null;
  }

  // useIdTokenAuthRequest puts the id_token in params
  const idToken =
    response.params?.id_token ||
    response.authentication?.idToken;

  if (!idToken) {
    console.warn('[SocialAuth] Google auth succeeded but no id_token received');
    return null;
  }

  return {
    provider: 'google',
    idToken,
  };
}

/**
 * Trigger Apple Sign-In using the native iOS dialog.
 * Returns a SocialAuthResult with the identityToken, or null on cancellation.
 */
export async function signInWithApple(): Promise<SocialAuthResult | null> {
  if (Platform.OS !== 'ios') {
    console.warn('[SocialAuth] Apple Sign-In is only available on iOS');
    return null;
  }

  try {
    const isAvailable = await AppleAuthentication.isAvailableAsync();
    if (!isAvailable) {
      console.warn('[SocialAuth] Apple Sign-In is not available on this device');
      return null;
    }

    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });

    if (!credential.identityToken) {
      console.warn('[SocialAuth] Apple Sign-In succeeded but no identityToken');
      return null;
    }

    // Apple only provides name/email on the FIRST sign-in; subsequent calls return null
    const fullName = credential.fullName;
    const name =
      fullName?.givenName && fullName?.familyName
        ? `${fullName.givenName} ${fullName.familyName}`
        : fullName?.givenName || undefined;

    return {
      provider: 'apple',
      idToken: credential.identityToken,
      name,
      email: credential.email || undefined,
    };
  } catch (error: any) {
    // User cancelled — not an error
    if (error.code === 'ERR_REQUEST_CANCELED') {
      return null;
    }
    throw error;
  }
}

/**
 * Send the social auth token to the backend and handle the response.
 * Stores tokens and fetches user profile on success.
 */
export async function authenticateWithBackend(
  result: SocialAuthResult
): Promise<AuthResponse> {
  const response = await ApiClient.post<SocialLoginBackendResponse>('/auth/social', {
    provider: result.provider,
    id_token: result.idToken,
    name: result.name,
    email: result.email,
  });

  if (!response.success || !response.data) {
    const errMsg =
      typeof response.error === 'string' ? response.error : 'Social login failed';
    throw new Error(errMsg);
  }

  const data = response.data;

  // Store tokens so subsequent API calls are authenticated
  await StorageService.setSecure('auth_token', data.access_token);
  await StorageService.setSecure('refresh_token', data.refresh_token);

  // Fetch user profile from /auth/me
  let user: User = {
    id: '',
    email: result.email || '',
    name: result.name || '',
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
        email: me.email || result.email || '',
        name: me.full_name || me.name || result.name || '',
        tier: me.tier || 'bronze',
        totalSavings: me.total_savings || 0,
        tripsCount: me.trips_count || 0,
        points: me.points || 0,
      };
    }
  } catch {
    console.warn('[SocialAuth] Failed to fetch user profile, using defaults');
  }

  await StorageService.setSecure('user_data', JSON.stringify(user));

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    token_type: data.token_type || 'bearer',
    user,
  };
}
