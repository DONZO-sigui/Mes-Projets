import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiRequest, type AuthUser, type Locale } from "./api";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  restoreError: string | null;
  signIn: (identifier: string, password: string) => Promise<void>;
  register: (input: {
    email: string;
    phone?: string;
    password: string;
    accountType: "traveler" | "owner";
    displayName?: string;
    preferredLocale: Locale;
    acceptedPrivacyNotice: true;
    privacyNoticeVersion: string;
  }) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function loadCurrentUser(): Promise<AuthUser> {
  const result = await apiRequest<{ user: AuthUser }>("/auth/me");
  return result.user;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionStorage.getItem("vg-access-token")) {
      setIsLoading(false);
      return;
    }
    void loadCurrentUser()
      .then(setUser)
      .catch((error: unknown) => {
        setRestoreError(error instanceof Error ? error.message : "Account restore failed.");
        if (typeof error === "object" && error !== null && "status" in error && error.status === 401) {
          sessionStorage.removeItem("vg-access-token");
        }
      })
      .finally(() => setIsLoading(false));
  }, []);

  const signIn = useCallback(async (identifier: string, password: string) => {
    const result = await apiRequest<{ accessToken: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: identifier, password }),
    });
    sessionStorage.setItem("vg-access-token", result.accessToken);
    setUser(await loadCurrentUser());
    setRestoreError(null);
  }, []);

  const register = useCallback(async (input: {
    email: string;
    phone?: string;
    password: string;
    accountType: "traveler" | "owner";
    displayName?: string;
    preferredLocale: Locale;
    acceptedPrivacyNotice: true;
    privacyNoticeVersion: string;
  }) => {
    await apiRequest<{ message: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }, []);

  const signOut = useCallback(() => {
    sessionStorage.removeItem("vg-access-token");
    setUser(null);
    setRestoreError(null);
  }, []);

  const value = useMemo(
    () => ({ user, isLoading, restoreError, signIn, register, signOut }),
    [user, isLoading, restoreError, signIn, register, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return context;
}
