"use client";

import { useCallback, useState } from "react";

import { apiRequest } from "@/lib/api";
import type { AuthMode, User } from "@/lib/types";

interface TokenResponse {
  access_token: string;
  token_type?: string;
  expires_in?: number;
}

export interface UseAuthReturn {
  token: string | null;
  user: User | null;
  authMode: AuthMode;
  busy: boolean;
  error: string | null;
  isAuthenticated: boolean;
  setAuthMode: (mode: AuthMode) => void;
  toggleAuthMode: () => void;
  setUser: (user: User | null) => void;
  clearError: () => void;
  login: (email: string, password: string) => Promise<string>;
  register: (email: string, password: string) => Promise<string>;
  logout: () => Promise<void>;
  refreshUser: (accessToken?: string) => Promise<User | null>;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

export function useAuth(): UseAuthReturn {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthModeState] = useState<AuthMode>("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setAuthMode = useCallback((mode: AuthMode) => {
    setAuthModeState(mode);
    setError(null);
  }, []);

  const toggleAuthMode = useCallback(() => {
    setAuthModeState((current) => (current === "login" ? "register" : "login"));
    setError(null);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const refreshUser = useCallback(
    async (accessToken?: string): Promise<User | null> => {
      const activeToken = accessToken ?? token;
      if (!activeToken) {
        setUser(null);
        return null;
      }
      const me = await apiRequest<User>("/auth/me", activeToken);
      setUser(me);
      return me;
    },
    [token],
  );

  const login = useCallback(async (email: string, password: string): Promise<string> => {
    setBusy(true);
    setError(null);
    try {
      const session = await apiRequest<TokenResponse>("/auth/token", null, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setToken(session.access_token);
      try {
        const me = await apiRequest<User>("/auth/me", session.access_token);
        setUser(me);
      } catch {
        // Workspace data loaders can also fetch /auth/me if needed.
      }
      return session.access_token;
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const register = useCallback(
    async (email: string, password: string): Promise<string> => {
      setBusy(true);
      setError(null);
      try {
        const createdUser = await apiRequest<User>("/auth/register", null, {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        const session = await apiRequest<TokenResponse>("/auth/token", null, {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        setToken(session.access_token);
        setUser(createdUser);
        return session.access_token;
      } catch (err) {
        const message = getErrorMessage(err);
        setError(message);
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    const activeToken = token;
    setBusy(true);
    setError(null);
    try {
      if (activeToken) {
        await apiRequest<void>("/auth/logout", activeToken, {
          method: "POST",
        }).catch(() => undefined);
      }
    } finally {
      setToken(null);
      setUser(null);
      setBusy(false);
    }
  }, [token]);

  return {
    token,
    user,
    authMode,
    busy,
    error,
    isAuthenticated: Boolean(token),
    setAuthMode,
    toggleAuthMode,
    setUser,
    clearError,
    login,
    register,
    logout,
    refreshUser,
  };
}
