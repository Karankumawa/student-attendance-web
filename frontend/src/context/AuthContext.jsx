import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import axiosClient from '../api/axiosClient';

const AuthContext = createContext(null);

const isJwtExpired = (jwtToken) => {
  if (!jwtToken || typeof jwtToken !== 'string') return true;
  try {
    const parts = jwtToken.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (typeof payload.exp === 'number') {
      return payload.exp * 1000 <= Date.now();
    }
    return false;
  } catch {
    return false;
  }
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => {
    const stored = localStorage.getItem('edu_auth_token');
    if (stored && isJwtExpired(stored)) {
      localStorage.removeItem('edu_auth_token');
      localStorage.removeItem('edu_user');
      return null;
    }
    return stored || null;
  });
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('edu_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      localStorage.removeItem('edu_user');
      return null;
    }
  });
  const [loading, setLoading] = useState(() => {
    const stored = localStorage.getItem('edu_auth_token');
    if (!stored || isJwtExpired(stored)) return false;
    try {
      const savedUser = JSON.parse(localStorage.getItem('edu_user') || 'null');
      return !savedUser?.role;
    } catch {
      return true;
    }
  });

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('edu_auth_token');
    localStorage.removeItem('edu_user');
  }, []);

  // Validate session on mount (non-blocking when cached user session is already present)
  useEffect(() => {
    const verifyToken = async () => {
      const storedToken = localStorage.getItem('edu_auth_token');
      if (storedToken) {
        if (isJwtExpired(storedToken)) {
          logout();
          setLoading(false);
          return;
        }
        try {
          const res = await axiosClient.get('/auth/me');
          if (res.data.success) {
            setUser(res.data.user);
            localStorage.setItem('edu_user', JSON.stringify(res.data.user));
          }
        } catch (err) {
          if (err.response?.status === 401) {
            console.warn('Session expired or invalid, logging out:', err.message);
            logout();
          } else {
            console.warn('Backend server verification unreachable, maintaining cached session:', err.message);
          }
        }
      }
      setLoading(false);
    };

    verifyToken();

    // Listen for 401 unauthorized events emitted from axiosClient
    const handleUnauthorized = () => {
      logout();
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, [logout]);

  const login = useCallback(async (email, password, role) => {
    try {
      const payload = { email, password };
      if (role) payload.role = role;
      const response = await axiosClient.post('/auth/login', payload);
      if (response.data.success) {
        const { token: receivedToken, user: receivedUser } = response.data;
        setToken(receivedToken);
        setUser(receivedUser);
        localStorage.setItem('edu_auth_token', receivedToken);
        localStorage.setItem('edu_user', JSON.stringify(receivedUser));
        return { success: true, role: receivedUser.role };
      }
      return { success: false, message: response.data.message || 'Login failed' };
    } catch (err) {
      const message =
        err.response?.data?.message || err.message || 'An error occurred during authentication';
      return { success: false, message };
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token),
      isAdmin: user?.role === 'admin',
      isStudent: user?.role === 'student',
      loading,
      login,
      logout,
    }),
    [user, token, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
