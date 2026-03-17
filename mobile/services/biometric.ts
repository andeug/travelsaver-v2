import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';
import { StorageService } from './storage';

const BIOMETRIC_TOKEN_KEY = 'biometric_auth_token';
const BIOMETRIC_ENABLED_KEY = 'biometric_enabled';

export type BiometricType = 'fingerprint' | 'facial' | 'iris' | 'none';

export interface BiometricStatus {
  isAvailable: boolean;
  biometricType: BiometricType;
  isEnrolled: boolean;
  isEnabled: boolean;
}

/**
 * Service for biometric authentication (Face ID / Fingerprint).
 * Uses expo-local-authentication for hardware biometric checks and
 * expo-secure-store (via StorageService) for token persistence.
 */
export class BiometricService {
  /**
   * Check whether the device supports biometric authentication and whether
   * the user has enrolled biometrics on the device.
   */
  static async getStatus(): Promise<BiometricStatus> {
    try {
      const isAvailable = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync();

      let biometricType: BiometricType = 'none';
      if (supportedTypes.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
        biometricType = 'facial';
      } else if (supportedTypes.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
        biometricType = 'fingerprint';
      } else if (supportedTypes.includes(LocalAuthentication.AuthenticationType.IRIS)) {
        biometricType = 'iris';
      }

      const enabledFlag = await StorageService.getSecure(BIOMETRIC_ENABLED_KEY);
      const isEnabled = enabledFlag === 'true';

      return { isAvailable, biometricType, isEnrolled, isEnabled };
    } catch (error) {
      console.error('[BiometricService] getStatus error:', error);
      return { isAvailable: false, biometricType: 'none', isEnrolled: false, isEnabled: false };
    }
  }

  /**
   * Returns a user-friendly label for the biometric type, e.g. "Face ID" on iOS.
   */
  static getBiometricLabel(type: BiometricType): string {
    switch (type) {
      case 'facial':
        return Platform.OS === 'ios' ? 'Face ID' : 'Face Recognition';
      case 'fingerprint':
        return Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
      case 'iris':
        return 'Iris Scanner';
      default:
        return 'Biometric';
    }
  }

  /**
   * Prompt the user for biometric authentication.
   * Returns true if the authentication succeeded, false otherwise.
   */
  static async authenticate(promptMessage?: string): Promise<boolean> {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: promptMessage || 'Authenticate to continue',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
        fallbackLabel: 'Use Passcode',
      });

      return result.success;
    } catch (error) {
      console.error('[BiometricService] authenticate error:', error);
      return false;
    }
  }

  /**
   * Store the auth token under biometric protection.
   * This should be called after the user successfully authenticates via biometric
   * and opts in to biometric login.
   */
  static async storeToken(token: string): Promise<void> {
    await StorageService.setSecure(BIOMETRIC_TOKEN_KEY, token);
    await StorageService.setSecure(BIOMETRIC_ENABLED_KEY, 'true');
  }

  /**
   * Retrieve the stored auth token (used during biometric login).
   * Returns null if no token is stored.
   */
  static async getStoredToken(): Promise<string | null> {
    return StorageService.getSecure(BIOMETRIC_TOKEN_KEY);
  }

  /**
   * Remove stored biometric token and disable biometric login.
   */
  static async removeToken(): Promise<void> {
    await StorageService.removeSecure(BIOMETRIC_TOKEN_KEY);
    await StorageService.removeSecure(BIOMETRIC_ENABLED_KEY);
  }

  /**
   * Enable biometric login: authenticate first, then store the current auth token.
   * Returns true if the whole flow succeeded.
   */
  static async enable(): Promise<boolean> {
    const authenticated = await this.authenticate('Authenticate to enable biometric login');
    if (!authenticated) return false;

    const token = await StorageService.getSecure('auth_token');
    if (!token) {
      console.warn('[BiometricService] No auth token to store');
      return false;
    }

    await this.storeToken(token);
    return true;
  }

  /**
   * Disable biometric login by removing the stored token.
   */
  static async disable(): Promise<void> {
    await this.removeToken();
  }

  /**
   * Perform biometric login: prompt for biometric, then return the stored token.
   * Returns the token string on success, or null on failure.
   */
  static async loginWithBiometric(): Promise<string | null> {
    const status = await this.getStatus();
    if (!status.isAvailable || !status.isEnrolled || !status.isEnabled) {
      return null;
    }

    const authenticated = await this.authenticate('Sign in with biometrics');
    if (!authenticated) return null;

    return this.getStoredToken();
  }
}
