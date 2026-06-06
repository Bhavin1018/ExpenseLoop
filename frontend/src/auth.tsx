import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { storage } from '@/src/utils/storage';
import { api, setToken, type User } from '@/src/api';

type Ctx = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, currency?: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (u: User | null) => void;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const bootstrap = useCallback(async () => {
    const tok = await storage.secureGet<string>('auth_token', '');
    if (tok) {
      try {
        const u = await Promise.race([
          api.me(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('timeout')), 8000)
          ),
        ]);
        setUser(u);
      } catch {
        await setToken(null);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const login = async (email: string, password: string) => {
    const r = await api.login({ email, password });
    await setToken(r.token);
    setUser(r.user);
  };
  const register = async (email: string, password: string, name: string, currency = 'USD') => {
    const r = await api.register({ email, password, name, default_currency: currency });
    await setToken(r.token);
    setUser(r.user);
  };
  const logout = async () => {
    await setToken(null);
    setUser(null);
  };
  const refresh = async () => {
    try {
      const u = await api.me();
      setUser(u);
    } catch {
      /* ignore */
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
