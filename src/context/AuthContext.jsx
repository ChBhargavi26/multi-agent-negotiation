import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  fetchCurrentUser,
  getAuthToken,
  getSystemStatus,
  loginAsGuest,
  loginUser,
  registerUser,
  setAuthToken,
} from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [dbMode, setDbMode] = useState("checking");
  const [loading, setLoading] = useState(true);

  const refreshStatus = useCallback(async () => {
    try {
      const status = await getSystemStatus();
      setDbMode(status.database || "local_fallback");
    } catch {
      setDbMode("offline");
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      await refreshStatus();
      const token = getAuthToken();
      if (token) {
        try {
          const data = await fetchCurrentUser();
          if (active) setUser(data.user);
        } catch {
          setAuthToken("");
          if (active) setUser(null);
        }
      }
      if (active) setLoading(false);
    }
    init();
    return () => {
      active = false;
    };
  }, [refreshStatus]);

  const signIn = async (credentials) => {
    const data = await loginUser(credentials);
    setAuthToken(data.access_token);
    setUser(data.user);
    if (data.database) setDbMode(data.database);
    return data.user;
  };

  const signUp = async (details) => {
    const data = await registerUser(details);
    setAuthToken(data.access_token);
    setUser(data.user);
    if (data.database) setDbMode(data.database);
    return data.user;
  };

  const continueAsGuest = async () => {
    const data = await loginAsGuest();
    setAuthToken(data.access_token);
    setUser(data.user);
    if (data.database) setDbMode(data.database);
    return data.user;
  };

  const signOut = () => {
    setAuthToken("");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        dbMode,
        loading,
        signIn,
        signUp,
        continueAsGuest,
        signOut,
        refreshStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
