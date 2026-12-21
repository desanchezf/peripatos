import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { APP_BASE } from "../app.config";
import { getUserManager } from "./oidc";

/** /auth/callback: termina el login (code + PKCE) y vuelve a la página de la que se vino. */
export function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return; // StrictMode monta dos veces: el código solo se puede canjear una
    done.current = true;
    const manager = getUserManager();
    if (!manager) {
      navigate(APP_BASE, { replace: true });
      return;
    }
    manager
      .signinRedirectCallback()
      .then((user) => {
        const returnTo = (user.state as { returnTo?: string } | undefined)?.returnTo;
        navigate(returnTo && returnTo !== "/auth/callback" ? returnTo : APP_BASE, { replace: true });
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, [navigate]);

  return <p className="p-6 text-ink-muted">{error ? `No se pudo iniciar sesión: ${error}` : "Entrando…"}</p>;
}
