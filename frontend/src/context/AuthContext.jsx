import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getMeRequest,
  loginRequest,
  logoutRequest,
  registerRequest,
} from '../services/authService.js';
import { extractApiError } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState('');

  // Guards against duplicate StrictMode mount calls and duplicate auth submissions
  const hasRestoredRef = useRef(false);
  const refreshPromiseRef = useRef(null);
  const authBusyRef = useRef(false);

  const refreshUser = useCallback(async () => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    refreshPromiseRef.current = getMeRequest()
      .then((data) => {
        setUser(data.user || null);
        return data.user || null;
      })
      .catch((error) => {
        const parsed = extractApiError(error);
        if (parsed.status === 401) {
          setUser(null);
          if (parsed.code === 'TOKEN_EXPIRED') {
            setSessionNotice('Your session has expired. Please log in again.');
          }
          return null;
        }
        // Keep current state cleanly on transient server/network error during refresh
        setUser(null);
        return null;
      })
      .finally(() => {
        refreshPromiseRef.current = null;
      });

    return refreshPromiseRef.current;
  }, []);

  useEffect(() => {
    if (hasRestoredRef.current) {
      return;
    }
    hasRestoredRef.current = true;

    refreshUser().finally(() => {
      setIsLoading(false);
    });
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    if (authBusyRef.current) {
      return { ok: false, duplicate: true };
    }
    authBusyRef.current = true;
    try {
      const data = await loginRequest(credentials);
      setUser(data.user || null);
      setSessionNotice('');
      return { ok: true, user: data.user || null };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Invalid credentials.') };
    } finally {
      authBusyRef.current = false;
    }
  }, []);

  const register = useCallback(async (payload) => {
    if (authBusyRef.current) {
      return { ok: false, duplicate: true };
    }
    authBusyRef.current = true;
    try {
      const data = await registerRequest(payload);
      setUser(data.user || null);
      setSessionNotice('');
      return { ok: true, user: data.user || null };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Unable to create account.') };
    } finally {
      authBusyRef.current = false;
    }
  }, []);

  const logout = useCallback(async () => {
    if (authBusyRef.current) {
      return { ok: false, duplicate: true };
    }
    authBusyRef.current = true;
    try {
      await logoutRequest();
      setUser(null);
      setSessionNotice('');
      return { ok: true };
    } catch (error) {
      // Do NOT falsely claim server-side logout succeeded when the request failed
      return {
        ok: false,
        error: extractApiError(error, 'Could not complete logout. Please try again.'),
      };
    } finally {
      authBusyRef.current = false;
    }
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice('');
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      sessionNotice,
      clearSessionNotice,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isLoading, sessionNotice, clearSessionNotice, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
