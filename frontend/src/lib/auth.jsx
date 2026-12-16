import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api, SESSION_KEY } from "./api.js";
import { clearCache } from "./cache.js";

// Sesi: { token, user:{ user_id, full_name, username, role: 'admin'|'staff', assigned_cart_id } } jaja
// Disimpan di sessionStorage (hilang saat tab ditutup). Backend: POST /api/v1/auth/login.
const AuthCtx = createContext(null);

const read = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
};
const write = (s) => {
  try {
    s
      ? sessionStorage.setItem(SESSION_KEY, JSON.stringify(s))
      : sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* abaikan dulu ygy */
  }
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(read);

  const logout = useCallback(() => {
    write(null);
    clearCache();
    setSession(null);
  }, []);

  const updateUser = useCallback((user) => {
    setSession((s) => {
      const next = s && { ...s, user };
      write(next);
      return next;
    });
  }, []);

  const login = useCallback(async (username, password) => {
    const data = await api("/auth/login", {
      method: "POST",
      auth: false,
      body: JSON.stringify({ username, password }),
    });
    clearCache();
    write(data);
    setSession(data);
    return data.user;
  }, []);

  useEffect(() => {
    window.addEventListener("ks:unauthorized", logout);
    return () => window.removeEventListener("ks:unauthorized", logout);
  }, [logout]);

  return (
    <AuthCtx.Provider
      value={{ user: session?.user ?? null, login, logout, updateUser }}
    >
      {children}
    </AuthCtx.Provider>
  );
}
export const useAuth = () => useContext(AuthCtx);
