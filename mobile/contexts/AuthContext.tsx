import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { AuthService, User, AuthResponse, LoginRequest, RegisterRequest } from '../services/auth';
import { StorageService } from '../services/storage';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isSignedIn: boolean;
  login: (credentials: LoginRequest) => Promise<void>;
  register: (data: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (data: Partial<User>) => Promise<void>;
  refreshToken: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(false);

  // Initialize auth state on app launch
  useEffect(() => {
    bootstrapAsync();
  }, []);

  const bootstrapAsync = async () => {
    try {
      setIsLoading(true);
      const userData = await AuthService.getCurrentUser();
      const isAuth = await AuthService.isAuthenticated();

      if (isAuth && userData) {
        setUser(userData);
        setIsSignedIn(true);
      } else {
        setUser(null);
        setIsSignedIn(false);
      }
    } catch (error) {
      console.error('Bootstrap error:', error);
      setUser(null);
      setIsSignedIn(false);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (credentials: LoginRequest) => {
    try {
      setIsLoading(true);
      const response = await AuthService.login(credentials);

      if (response) {
        setUser(response.user);
        setIsSignedIn(true);
      }
    } catch (error) {
      console.error('Login context error:', error);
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
        setUser(response.user);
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
      setUser(null);
      setIsSignedIn(false);
    } catch (error) {
      console.error('Logout context error:', error);
      throw error;
    } finally {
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

  const value: AuthContextType = {
    user,
    isLoading,
    isSignedIn,
    login,
    register,
    logout,
    updateUser,
    refreshToken,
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
