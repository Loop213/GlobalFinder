'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Permission, UserRole } from '@gbf/shared';
import { apiRequest, clearTokens, getAccessToken, getRefreshToken, setTokens } from './api';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  jobTitle?: string;
  phone?: string;
  timezone?: string;
  avatarUrl?: string;
  lastLoginAt?: string;
  createdAt?: string;
  organizationId: string;
  organizationName: string;
  emailVerified: boolean;
  demoModeEnabled?: boolean;
  permissions: Permission[];
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    organizationName: string;
    industry?: string;
    country?: string;
  }) => Promise<{ verificationToken?: string }>;
  logout: () => Promise<void>;
  hasPermission: (perm: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await apiRequest<AuthUser>('/auth/me');
      setUser(data);
    } catch {
      clearTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const { data } = await apiRequest<{
      user: AuthUser;
      tokens: { accessToken: string; refreshToken: string };
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setTokens(data.tokens.accessToken, data.tokens.refreshToken);
    setUser(data.user);
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    organizationName: string;
    industry?: string;
    country?: string;
  }) => {
    const { data } = await apiRequest<{
      user: AuthUser;
      tokens: { accessToken: string; refreshToken: string };
      verificationToken?: string;
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setTokens(data.tokens.accessToken, data.tokens.refreshToken);
    await refreshUser();
    return { verificationToken: data.verificationToken };
  };

  const logout = async () => {
    const refreshToken = getRefreshToken();
    try {
      await apiRequest('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // ignore logout network failure
    }
    clearTokens();
    setUser(null);
    router.push('/login');
  };

  const hasPermission = (perm: Permission) => {
    if (!user) return false;
    if (user.role === 'super_admin') return true;
    return user.permissions?.includes(perm) ?? false;
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, refreshUser, login, register, logout, hasPermission }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
