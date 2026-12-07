import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUserDTO, UserRole } from '@flashcheck/shared';
import { apiFetch } from '../services/api';

interface LoginParams {
  identifier: string;
  password: string;
  role?: UserRole;
  rememberMe?: boolean;
}

interface AuthContextValue {
  user: AuthUserDTO | null;
  isLoading: boolean;
  refreshUser: () => Promise<void>;
  login: (params: LoginParams) => Promise<AuthUserDTO>;
  logout: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<AuthUserDTO | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: AuthUserDTO }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (params: LoginParams) => {
    const data = await apiFetch<{ user: AuthUserDTO }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        refreshUser,
        login,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
