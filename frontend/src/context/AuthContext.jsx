import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('edmo_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const verifySession = useCallback(async () => {
    const token = localStorage.getItem('edmo_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await authApi.me();
      setUser(res.user);
      localStorage.setItem('edmo_user', JSON.stringify(res.user));
    } catch {
      localStorage.removeItem('edmo_token');
      localStorage.removeItem('edmo_user');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  const login = async (email, password) => {
    const res = await authApi.login({ email, password });
    localStorage.setItem('edmo_token', res.token);
    localStorage.setItem('edmo_user', JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    localStorage.removeItem('edmo_token');
    localStorage.removeItem('edmo_user');
    setUser(null);
  };

  const isMarketing = user?.role === 'marketing';
  const isAdvisor = user?.role === 'advisor';

  return (
    <AuthContext.Provider
      value={{ user, loading, login, logout, isMarketing, isAdvisor, verifySession }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
