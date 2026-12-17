import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authApi, authSession } from "../api";

const AuthContext = createContext({ user: null, ready: true, login: async () => {}, register: async () => {}, logout: async () => {} });

/** Holds the signed-in citizen. `ready` flips true once a saved session has been checked. */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(() => !authSession.get());

  useEffect(() => {
    if (!authSession.get()) return undefined;
    let alive = true;
    authApi
      .me()
      .then((u) => alive && setUser(u))
      .catch((err) => {
        if (err?.status === 401) authSession.clear(); // expired or revoked: quietly become anonymous
      })
      .finally(() => alive && setReady(true));
    return () => { alive = false; };
  }, []);

  const finish = useCallback((res) => {
    authSession.set(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const login = useCallback(async (email, password) => finish(await authApi.login({ email, password })), [finish]);
  const register = useCallback(async (name, email, password) => finish(await authApi.register({ name, email, password })), [finish]);
  const logout = useCallback(async () => {
    try { await authApi.logout(); } catch { /* the token is dropped locally either way */ }
    authSession.clear();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, ready, login, register, logout }), [user, ready, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
