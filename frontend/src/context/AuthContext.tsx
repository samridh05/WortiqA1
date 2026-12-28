import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  getMe,
  getStoredToken,
  login as apiLogin,
  loginWithGoogle as apiLoginWithGoogle,
  register as apiRegister,
  setStoredToken,
  setUnauthorizedHandler,
} from '../api/client';
import type { AuthUserResponse, LoginRequest, RegisterRequest } from '../types/api';

export interface AuthContextValue {
  user: AuthUserResponse | null;
  token: string | null;
  loading: boolean;
  login: (payload: LoginRequest) => Promise<AuthUserResponse>;
  register: (payload: RegisterRequest) => Promise<AuthUserResponse>;
  loginWithGoogle: (idToken: string) => Promise<AuthUserResponse>;
  updateUser: (nextUser: AuthUserResponse) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps): JSX.Element {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<AuthUserResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  const authEpochRef = useRef(0);
  const meAbortRef = useRef<AbortController | null>(null);

  const cancelHydration = useCallback(() => {
    authEpochRef.current += 1;
    meAbortRef.current?.abort();
    meAbortRef.current = null;
  }, []);

  const logout = useCallback(() => {
    cancelHydration();
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setLoading(false);
  }, [cancelHydration]);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [logout]);

  useEffect(() => {
    const initialToken = getStoredToken();
    if (!initialToken) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    meAbortRef.current = controller;
    const epoch = ++authEpochRef.current;
    setLoading(true);

    getMe(controller.signal)
      .then((me) => {
        if (controller.signal.aborted || authEpochRef.current !== epoch) return;
        setUser(me);
        setToken(initialToken);
      })
      .catch((err) => {
        if (controller.signal.aborted || authEpochRef.current !== epoch) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setStoredToken(null);
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (!controller.signal.aborted && authEpochRef.current === epoch) {
          setLoading(false);
          meAbortRef.current = null;
        }
      });

    return () => {
      controller.abort();
      if (meAbortRef.current === controller) {
        meAbortRef.current = null;
      }
    };
  }, []);

  const login = useCallback(async (payload: LoginRequest): Promise<AuthUserResponse> => {
    const res = await apiLogin(payload);
    cancelHydration();
    setStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setLoading(false);
    return res.user;
  }, [cancelHydration]);

  const register = useCallback(async (payload: RegisterRequest): Promise<AuthUserResponse> => {
    const res = await apiRegister(payload);
    cancelHydration();
    setStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setLoading(false);
    return res.user;
  }, [cancelHydration]);

  const loginWithGoogle = useCallback(async (idToken: string): Promise<AuthUserResponse> => {
    const res = await apiLoginWithGoogle({ idToken });
    cancelHydration();
    setStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setLoading(false);
    return res.user;
  }, [cancelHydration]);

  const updateUser = useCallback((nextUser: AuthUserResponse) => {
    setUser(nextUser);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      loading,
      login,
      register,
      loginWithGoogle,
      updateUser,
      logout,
    }),
    [user, token, loading, login, register, loginWithGoogle, updateUser, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
