import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { IUserProfile, PermissionCodeEnum } from '@ipos/shared';
import { tokenStore } from '../lib/token-store';
import { setOnUnauthorizedSession } from '../services/api.service';
import { authApi } from '../services/auth.service';

export interface AuthContextValue {
  user: IUserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasPermission: (requiredPermissions: PermissionCodeEnum[]) => boolean;
  login: (email: string, password: string) => Promise<IUserProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<IUserProfile | null>;
  setSession: (accessToken: string, nextUser: IUserProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Provides authentication state, in-memory session hydration, and permission checks.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<IUserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    setOnUnauthorizedSession(() => {
      setUser(null);
    });

    return () => {
      setOnUnauthorizedSession(null);
    };
  }, []);

  useEffect(() => {
    let ignore = false;

    async function hydrateSession(): Promise<void> {
      try {
        const session = await authApi.refresh();
        if (ignore) {
          return;
        }
        tokenStore.setAccessToken(session.accessToken);
        setUser(session.user);
      } catch {
        if (ignore) {
          return;
        }
        tokenStore.clear();
        setUser(null);
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void hydrateSession();

    return () => {
      ignore = true;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<IUserProfile> => {
      const session = await authApi.login({ email, password });
      tokenStore.setAccessToken(session.accessToken);
      setUser(session.user);
      return session.user;
    },
    []
  );

  const setSession = useCallback(
    (accessToken: string, nextUser: IUserProfile): void => {
      tokenStore.setAccessToken(accessToken);
      setUser(nextUser);
    },
    []
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } finally {
      tokenStore.clear();
      setUser(null);
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<IUserProfile | null> => {
    try {
      const profile = await authApi.getMe();
      setUser(profile);
      return profile;
    } catch {
      return null;
    }
  }, []);

  const hasPermission = useCallback(
    (requiredPermissions: PermissionCodeEnum[]): boolean => {
      if (requiredPermissions.length === 0) {
        return true;
      }
      const permissions = user?.permissions ?? [];
      return requiredPermissions.some((permission) =>
        permissions.includes(permission)
      );
    },
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      hasPermission,
      login,
      logout,
      refreshProfile,
      setSession,
    }),
    [user, isLoading, hasPermission, login, logout, refreshProfile, setSession]
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

/**
 * Returns the active authentication context; throws if used outside AuthProvider.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
