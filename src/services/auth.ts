import api from './api';
import AsyncStorage from '@react-native-async-storage/async-storage';

const authenticate = async (path: string, body: Record<string, unknown>, fallbackMessage: string) => {
  try {
    const response = await api.post(path, body);
    const { accessToken, user } = response.data;

    if (!accessToken) {
      throw new Error('No access token received from server');
    }

    await AsyncStorage.setItem('auth_token', accessToken);
    await AsyncStorage.setItem('user', JSON.stringify(user));

    return { success: true, user, token: accessToken };
  } catch (error: any) {
    const status = error?.response?.status;
    const data = error?.response?.data;
    // Don't dump HTML error pages (e.g. a 404 from the website) into the log
    console.error('Login Error details:', status, typeof data === 'string' ? '(non-JSON response)' : data || error.message);
    return {
      success: false,
      // Backend sends { error }; keep { message } as a fallback
      message:
        data?.error ||
        data?.message ||
        (status === 404 ? 'Sign-in is not available on the server yet. Please contact your admin.' : fallbackMessage),
    };
  }
};

export const login = (username: string, password: string) =>
  authenticate('/auth/login', { username, password }, 'Invalid credentials or connection error');

/** Sign in with the 6-digit PIN an admin set for the user. The PIN alone identifies the user. */
export const pinLogin = (pin: string) =>
  authenticate('/auth/pin-login', { pin }, 'Could not sign in. Check your PIN and connection.');

export const logout = async () => {
  await AsyncStorage.removeItem('auth_token');
  await AsyncStorage.removeItem('user');
};

export const isAuthenticated = async () => {
  const token = await AsyncStorage.getItem('auth_token');
  return !!token;
};

export const getUser = async () => {
  const userJson = await AsyncStorage.getItem('user');
  return userJson ? JSON.parse(userJson) : null;
};
