import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { UNAUTHORIZED_EVENT, apiGet, apiPost } from "../api/client";
import { config } from "../config";
import { loadSession, saveSession, sessionFromToken, type LocalSession } from "./local";
import { getUserManager, setAccessToken, type User } from "./oidc";

interface AuthContextValue {
  /** Sesión iniciada (en modo "dev", siempre). */
  isAuthenticated: boolean;
  /** Mientras se recupera la sesión guardada al cargar la página. */
  loading: boolean;
  /** El IdP rechazó o caducó la sesión (no se cerró con «Salir»). */
  sessionExpired: boolean;
  user: { sub: string; name?: string; email?: string } | null;
  login: (returnTo?: string) => Promise<void>;
  /** Login local (authMode "local"): usuario y contraseña; lanza ApiError si no son válidos. */
  loginWithPassword: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toUser(user: User | null) {
  return user ? { sub: user.profile.sub, name: user.profile.name, email: user.profile.email } : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const manager = getUserManager();
  const devMode = config.authMode === "dev";
  const localMode = config.authMode === "local";
  const [oidcUser, setOidcUser] = useState<User | null>(null);
  // Modo local: la sesión guardada (token del backend) si no ha caducado.
  const [localSession, setLocalSession] = useState<LocalSession | null>(() => {
    const session = localMode ? loadSession() : null;
    if (session) setAccessToken(session.token);
    return session;
  });
  const [loading, setLoading] = useState(config.authMode === "oidc");
  const [sessionExpired, setSessionExpired] = useState(false);
  // Modo dev: no hay token; el usuario es el que fija el backend (AUTH_DEV_SUB), así que se le pregunta
  const [devUser, setDevUser] = useState<{ sub: string; name?: string; email?: string }>({ sub: "dev", name: "Dev" });

  useEffect(() => {
    if (!devMode) return;
    apiGet<{ sub: string; claims: { preferred_username?: string; name?: string; email?: string } }>("/api/me/")
      .then((me) => setDevUser({ sub: me.sub, name: me.claims.preferred_username || me.claims.name || me.sub, email: me.claims.email }))
      .catch(() => {});
  }, [devMode]);

  const apply = useCallback((user: User | null) => {
    const valid = user && !user.expired ? user : null;
    setOidcUser(valid);
    setAccessToken(valid?.access_token ?? null);
  }, []);

  useEffect(() => {
    if (!manager) return;
    manager.getUser().then(apply).finally(() => setLoading(false));
    const onLoaded = (user: User) => apply(user);
    const onExpired = () => {
      apply(null);
      setSessionExpired(true);
    };
    manager.events.addUserLoaded(onLoaded);
    manager.events.addAccessTokenExpired(onExpired);
    manager.events.addSilentRenewError(onExpired);
    return () => {
      manager.events.removeUserLoaded(onLoaded);
      manager.events.removeAccessTokenExpired(onExpired);
      manager.events.removeSilentRenewError(onExpired);
    };
  }, [manager, apply]);

  const applyLocal = useCallback((session: LocalSession | null) => {
    saveSession(session);
    setAccessToken(session?.token ?? null);
    setLocalSession(session);
  }, []);

  // Modo local: al caducar el token se cierra la sesión (y RequireAuth vuelve a pedir usuario y contraseña).
  useEffect(() => {
    if (!localSession) return;
    const ms = localSession.expiresAt * 1000 - Date.now();
    const timer = window.setTimeout(() => {
      applyLocal(null);
      setSessionExpired(true);
    }, Math.max(ms, 0));
    return () => window.clearTimeout(timer);
  }, [localSession, applyLocal]);

  useEffect(() => {
    const onUnauthorized = () => {
      apply(null);
      if (localMode) applyLocal(null);
      setSessionExpired(true);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [apply, applyLocal, localMode]);

  const loginWithPassword = useCallback(
    async (username: string, password: string) => {
      const res = await apiPost<{ access_token: string; expires_at: number }>("/api/auth/login/", { username, password });
      setSessionExpired(false);
      applyLocal(sessionFromToken(res.access_token, res.expires_at));
    },
    [applyLocal],
  );

  const login = useCallback(
    async (returnTo?: string) => {
      setSessionExpired(false);
      await manager?.signinRedirect({ state: { returnTo: returnTo ?? window.location.pathname } });
    },
    [manager],
  );

  const logout = useCallback(async () => {
    apply(null);
    if (localMode) {
      applyLocal(null);
      return;
    }
    await manager?.signoutRedirect();
  }, [manager, apply, applyLocal, localMode]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isAuthenticated: devMode || (localMode ? localSession !== null : oidcUser !== null),
      loading,
      sessionExpired,
      user: devMode ? devUser : localMode ? (localSession?.user ?? null) : toUser(oidcUser),
      login,
      loginWithPassword,
      logout,
    }),
    [devMode, devUser, localMode, localSession, oidcUser, loading, sessionExpired, login, loginWithPassword, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
