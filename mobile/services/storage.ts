import * as SecureStore from 'expo-secure-store';

export class StorageService {
  /**
   * Save a value to secure storage
   */
  static async setSecure(key: string, value: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch (error) {
      console.error(`Error saving to secure storage (${key}):`, error);
      throw error;
    }
  }

  /**
   * Retrieve a value from secure storage
   */
  static async getSecure(key: string): Promise<string | null> {
    try {
      const value = await SecureStore.getItemAsync(key);
      return value;
    } catch (error) {
      console.error(`Error retrieving from secure storage (${key}):`, error);
      return null;
    }
  }

  /**
   * Remove a value from secure storage
   */
  static async removeSecure(key: string): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch (error) {
      console.error(`Error removing from secure storage (${key}):`, error);
    }
  }

  /**
   * Clear all secure storage
   */
  static async clearAll(): Promise<void> {
    try {
      const keys = [
        'auth_token',
        'refresh_token',
        'user_data',
        'remember_me',
        'biometric_auth_token',
        'biometric_enabled',
      ];

      for (const key of keys) {
        await this.removeSecure(key);
      }
    } catch (error) {
      console.error('Error clearing secure storage:', error);
    }
  }
}
