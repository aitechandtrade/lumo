import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authApi, learningStyleApi, setAccessToken, getAccessToken } from '../services/api';
import type { User, LearningStyleProfileResponse, TokenResponse } from '../types';
import toast from 'react-hot-toast';

interface AuthContextType {
  user: User | null;
  learning_profile: LearningStyleProfileResponse | null;
  isLoading: boolean;
  login: () => Promise<void>;
  logout: () => void;
  updateProfile: (profile: LearningStyleProfileResponse) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [learningProfile, setLearningProfile] = useState<LearningStyleProfileResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const token = getAccessToken();
      if (token) {
        try {
          // JWT payloads are base64url; atob alone fails on '-'/'_'
          const payloadPart = token.split('.')[1];
          const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
          const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
          const payload = JSON.parse(window.atob(padded));
          // Check expiry
          if (payload.exp && payload.exp * 1000 < Date.now()) {
            setAccessToken(null);
            setIsLoading(false);
            return;
          }
          setUser({ id: payload.sub, is_demo: payload.is_demo || false });
          setAccessToken(token); // ensure axios has it

          // Try to load learning profile (404 = not taken quiz yet)
          try {
            const profileRes = await learningStyleApi.getProfile();
            setLearningProfile(profileRes.data);
          } catch {
            // No profile yet - fine
          }
        } catch {
          setAccessToken(null);
        }
      }
      setIsLoading(false);
    };
    initAuth();
  }, []);

  const login = async () => {
    const loadingToast = toast.loading('Creating your demo account...');
    try {
      const response = await authApi.demoLogin();
      const data: TokenResponse = response.data;

      setAccessToken(data.access_token);
      setUser({ id: data.user_id, is_demo: data.is_demo });

      toast.dismiss(loadingToast);
      toast.success('Welcome to AI Study Twin! 🎓');
    } catch (error: any) {
      toast.dismiss(loadingToast);
      toast.error(error.message || 'Failed to create demo account');
      throw error;
    }
  };

  const logout = () => {
    setAccessToken(null);
    setUser(null);
    setLearningProfile(null);
    toast.success('Logged out successfully');
  };

  const updateProfile = (profile: LearningStyleProfileResponse) => {
    setLearningProfile(profile);
  };

  return (
    <AuthContext.Provider value={{
      user,
      learning_profile: learningProfile,
      isLoading,
      login,
      logout,
      updateProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}