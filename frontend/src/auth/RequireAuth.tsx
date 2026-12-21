import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

import { config } from "../config";
import { useAuth } from "./AuthContext";
import { LoginForm } from "./LoginForm";

/** Pide login si no hay sesión: al IdP (y vuelve después a la misma página) o, en modo local, con el formulario. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, loading, login } = useAuth();
  const location = useLocation();

  const local = config.authMode === "local";

  useEffect(() => {
    if (!local && !loading && !isAuthenticated) void login(location.pathname + location.search);
  }, [local, loading, isAuthenticated, login, location]);

  if (local && !loading && !isAuthenticated) return <LoginForm />;
  if (loading || !isAuthenticated) return <p className="p-6 text-ink-muted">Entrando…</p>;
  return children;
}
