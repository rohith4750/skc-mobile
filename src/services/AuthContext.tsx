import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { login as apiLogin, pinLogin as apiPinLogin, logout as apiLogout } from './auth';
import { trackingService } from './trackingService';

interface AuthContextType {
  user: any;
  token: string | null;
  isLoading: boolean;
  signIn: (username: string, password: string) => Promise<any>;
  signInWithPin: (pin: string) => Promise<any>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

// Global logout listener callback for 401/403 session expiration
let logoutListener: (() => void) | null = null;
export const registerLogoutHandler = (handler: () => void) => {
  logoutListener = handler;
};
export const triggerGlobalLogout = () => {
  if (logoutListener) logoutListener();
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const authAttemptRef = useRef(0);

  const resetClientSessionState = useCallback(() => {
    try {
      // Lazy require avoids a Metro circular-dependency warning with apiSlice/store.
      const { store } = require('../redux/store');
      const { apiSlice } = require('./apiSlice');
      store.dispatch(apiSlice.util.resetApiState());
    } catch (e) {
      console.warn('Could not reset API cache on sign out:', e);
    }
    trackingService.clearToken();
    trackingService.stopTracking().catch(() => {});
  }, []);

  const signOut = useCallback(async () => {
    authAttemptRef.current += 1;
    try {
      await trackingService.stopTracking();
    } catch (e) {
      console.warn('Error stopping tracking on sign out', e);
    }
    try {
      await apiLogout();
      await AsyncStorage.multiRemove(['auth_token', 'user']);
    } catch (e) {
      console.error('Error signing out', e);
    } finally {
      resetClientSessionState();
      setToken(null);
      setUser(null);
    }
  }, [resetClientSessionState]);

  useEffect(() => {
    registerLogoutHandler(() => {
      signOut();
    });
  }, [signOut]);

  // Check for token on app start
  useEffect(() => {
    const loadStorageData = async () => {
      try {
        const savedToken = await AsyncStorage.getItem('auth_token');
        const savedUser = await AsyncStorage.getItem('user');
        
        if (savedToken && savedUser && savedToken.trim().length > 10) {
          const parsedUser = JSON.parse(savedUser);
          if (parsedUser && typeof parsedUser === 'object') {
            setToken(savedToken.trim());
            setUser(parsedUser);
          } else {
            await AsyncStorage.multiRemove(['auth_token', 'user']);
            setToken(null);
            setUser(null);
          }
        } else {
          // Strictly clear invalid token so user must log in first
          await AsyncStorage.multiRemove(['auth_token', 'user']);
          setToken(null);
          setUser(null);
        }
      } catch (e) {
        console.error('Error loading auth data', e);
        await AsyncStorage.multiRemove(['auth_token', 'user']);
        setToken(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };
    loadStorageData();
  }, []);

  const applyResult = (result: { success: boolean; token?: string; user?: any }, attemptId: number) => {
    // Ignore stale responses from earlier login attempts so a slow failed request
    // can never clear a newer successful session.
    if (attemptId !== authAttemptRef.current) return result;
    if (result.success && result.token) {
      setToken(result.token);
      setUser(result.user);
    } else {
      setToken(null);
      setUser(null);
    }
    return result;
  };

  const signIn = async (username: string, password: string) => {
    const attemptId = ++authAttemptRef.current;
    console.log('Attempting sign in for:', username);
    const result = await apiLogin(username, password);
    console.log('Login result:', result.success ? 'Success' : 'Failed');
    return applyResult(result, attemptId);
  };

  const signInWithPin = async (pin: string) => {
    const attemptId = ++authAttemptRef.current;
    const result = await apiPinLogin(pin);
    console.log('PIN login result:', result.success ? 'Success' : 'Failed');
    return applyResult(result, attemptId);
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, signIn, signInWithPin, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
