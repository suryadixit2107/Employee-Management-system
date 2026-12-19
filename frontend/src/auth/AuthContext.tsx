import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { api, refreshSession, setAccessToken, setSessionExpiredHandler } from "../api/client";
import { Me, TokenResponse } from "../api/types";

interface AuthState {
  user: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<Me>;
  logout: () => Promise<void>;
  applyToken: (data: TokenResponse) => void;
  isHR: boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const applyToken = useCallback((data: TokenResponse) => {
    setAccessToken(data.access_token);
    setUser(data.user);
  }, []);

  // on page load: the access token is only kept in memory, so use the
  // refresh cookie to get a new one (keeps the user logged in after F5)
  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAccessToken(null);
      setUser(null);
    });

    refreshSession()
      .then(async (ok) => {
        if (ok) setUser(await api<Me>("/auth/me"));
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    const data = await api<TokenResponse>("/auth/login", { method: "POST", body: { email, password } });
    applyToken(data);
    return data.user;
  };

  const logout = async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  const isHR = user?.role === "admin" || user?.role === "hr";

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, applyToken, isHR }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
