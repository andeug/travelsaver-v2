import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { Alert } from 'react-native';
import { AuthService, User, AuthResponse, LoginRequest, RegisterRequest, TwoFactorRequiredError } from '../services/auth';
import { StorageService } from '../services/storage';
import { ApiClient } from '../services/api';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isSignedIn: boolean;
  login: (credentials: LoginRequest & { rememberMe?: boolean }) => Promise<void>;
  verify2FA: (tempToken: string, code: string) => Promise<void>;
  register: (data: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (data: Partial<User>) => Promise<void>;
  refreshToken: () => Promise<boolean>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(false);

  const forceLogout = useCallback(async () => {
    console.warn('Session expired — forcing logout');
    await StorageService.clearAll();
    setUser(null);
    setIsSignedIn(false);
    Alert.alert(
      'Session Expired',
      'Your session has expired. Please sign in again to continue.',
    );
  }, []);

  // Subscribe to force-logout events from ApiClient (e.g. refresh token expired)
  useEffect(() => {
    const unsubscribe = ApiClient.onForceLogout(() => {
      forceLogout();
    });
    return unsubscribe;
  }, [forceLogout]);

  // Initialize auth state on app launch
  useEffect(() => {
    bootstrapAsync();
  }, []);

  const bootstrapAsync = async () => {
    try {
      setIsLoading(true);

      // Quick local check — no network needed
      const userData = await AuthService.getCurrentUser();
      const isAuth = await AuthService.isAuthenticated();

      if (isAuth && userData) {
        // Show cached user immediately
        setUser(userData);
        setIsSignedIn(true);
        setIsLoading(false);

        // Validate token in background (non-blocking)
        validateTokenInBackground(userData);
      } else {
        setUser(null);
        setIsSignedIn(false);
        setIsLoading(false);
      }
    } catch (error) {
      console.error('Bootstrap error:', error);
      setUser(null);
      setIsSignedIn(false);
      setIsLoading(false);
    }
  };

  const validateTokenInBackground = async (cachedUser: User) => {
    try {
      const meResponse = await ApiClient.get<any>('/auth/me', { timeout: 5000 });
      if (meResponse.success && meResponse.data) {
        const me = meResponse.data;
        const freshUser: User = {
          id: me.id || cachedUser.id,
          email: me.email || cachedUser.email,
          name: me.full_name
            || (me.first_name || me.last_name
                ? `${me.first_name || ''} ${me.last_name || ''}`.trim()
                : cachedUser.name),
          tier: me.tier || cachedUser.tier || 'bronze',
          totalSavings: me.total_savings || cachedUser.totalSavings || 0,
          tripsCount: me.trips_count || cachedUser.tripsCount || 0,
          points: me.points_balance || me.points || cachedUser.points || 0,
        };
        await StorageService.setSecure('user_data', JSON.stringify(freshUser));
        setUser(freshUser);
      } else if (meResponse.error?.includes('Session expired')) {
        setUser(null);
        setIsSignedIn(false);
      }
    } catch {
      console.warn('Could not validate token, using cached user data');
    }
  };

  const login = async (credentials: LoginRequest & { rememberMe?: boolean }) => {
    try {
      setIsLoading(true);
      const { rememberMe, ...loginCreds } = credentials;
      const response = await AuthService.login({
        ...loginCreds,
        remember_me: rememberMe ?? false,
      });

      if (response) {
        if (rememberMe) {
          await StorageService.setSecure('remember_me', 'true');
        } else {
          await StorageService.setSecure('remember_me', 'false');
        }

        setUser(response.user ?? null);
        setIsSignedIn(true);
      }
    } catch (error) {
      console.error('Login context error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const verify2FA = async (tempToken: string, code: string) => {
    try {
      setIsLoading(true);
      const response = await AuthService.validate2FA(tempToken, code);

      if (response) {
        setUser(response.user ?? null);
        setIsSignedIn(true);
      }
    } catch (error) {
      console.error('2FA verification error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (data: RegisterRequest) => {
    try {
      setIsLoading(true);
      const response = await AuthService.register(data);

      if (response) {
        setUser(response.user ?? null);
        setIsSignedIn(true);
      }
    } catch (error) {
      console.error('Register context error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      setIsLoading(true);
      await AuthService.logout();
    } catch (error) {
      console.error('Logout context error:', error);
    } finally {
      // Always ensure full cleanup regardless of API success/failure
      await StorageService.removeSecure('user_data');
      await StorageService.removeSecure('auth_token');
      await StorageService.removeSecure('refresh_token');
      await StorageService.removeSecure('remember_me');
      await StorageService.clearAll();
      setUser(null);
      setIsSignedIn(false);
      setIsLoading(false);
    }
  };

  const updateUser = async (data: Partial<User>) => {
    try {
      const updated = await AuthService.updateProfile(data);
      if (updated) {
        setUser(updated);
      }
    } catch (error) {
      console.error('Update user context error:', error);
      throw error;
    }
  };

  const refreshToken = async () => {
    try {
      return await AuthService.refreshAuthToken();
    } catch (error) {
      console.error('Refresh token context error:', error);
      return false;
    }
  };

  const refreshUser = async () => {
    if (user) {
      await validateTokenInBackground(user);
    }
  };

  const value: AuthContextType = {
    user,
    isLoading,
    isSignedIn,
    login,
    verify2FA,
    register,
    logout,
    updateUser,
    refreshToken,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
};
