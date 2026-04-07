import React, { createContext, useState, useContext, useEffect } from 'react';
import { authAPI } from '../api/backendApi';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const token = localStorage.getItem('backendAdminToken');
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const response = await authAPI.status();
      if (response.data.data.authenticated) {
        setIsAuthenticated(true);
        setUser(response.data.data);
      } else {
        localStorage.removeItem('backendAdminToken');
      }
    } catch (error) {
      localStorage.removeItem('backendAdminToken');
    } finally {
      setLoading(false);
    }
  };

  const login = async (password) => {
    try {
      const response = await authAPI.login(password);
      if (response.data.success) {
        localStorage.setItem('backendAdminToken', response.data.data.token);
        setIsAuthenticated(true);
        setUser({ role: 'admin', permissions: response.data.data.permissions || [] });
        return { success: true };
      }
    } catch (error) {
      const errorMessage = error.response?.data?.error?.message || 'Login failed';
      return { success: false, error: errorMessage };
    }
  };

  const logout = () => {
    localStorage.removeItem('backendAdminToken');
    setIsAuthenticated(false);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, loading, user, login, logout, checkAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
