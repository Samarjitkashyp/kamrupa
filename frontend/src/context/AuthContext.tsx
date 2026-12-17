import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, getStoredToken, setStoredToken, usersApi } from '../api/client';
import type { RegisterPayload, UserMe } from '../types';

interface AuthContextValue {
  currentUser: UserMe | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<UserMe>;
  logout: () => void;
  refreshMe: () => Promise<UserMe | null>;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserMe | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<UserMe | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshMe = useCallback(async (): Promise<UserMe | null> => {
    const token = getStoredToken();
    if (!token) {
      setCurrentUser(null);
      return null;
    }
    try {
      const me = await usersApi.me();
      setCurrentUser(me);
      return me;
    } catch {
      setStoredToken(null);
      setCurrentUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await refreshMe();
      setLoading(false);
    })();
  }, [refreshMe]);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await authApi.login(username, password);
      setStoredToken(res.access_token);
      await refreshMe();
    },
    [refreshMe],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<UserMe> => {
      const created = await authApi.register(payload);
      await login(created.username, payload.password);
      return created;
    },
    [login],
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setCurrentUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        loading,
        login,
        register,
        logout,
        refreshMe,
        setCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
