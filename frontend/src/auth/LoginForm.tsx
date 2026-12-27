import { useState, type FormEvent } from "react";

import { apiErrorMessage } from "../api/client";
import { Button, Card, Field, Logo } from "../components";
import { ThemeSwitcher, useAppTheme } from "../theming";
import { APP_ID } from "../app.config";
import { useAuth } from "./AuthContext";

/** Login local (authMode "local"): usuario y contraseña de la app. Lo muestra RequireAuth si no hay sesión. */
export function LoginForm() {
  const { loginWithPassword, sessionExpired } = useAuth();
  // Fuera del marco de la app: aplica su tema (paleta y modo guardados o los de la app), y se puede cambiar desde aquí
  const { theme, setPalette, toggleMode, reset } = useAppTheme();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await loginWithPassword(username.trim(), password);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <div className="absolute right-4 top-4">
        <ThemeSwitcher app={APP_ID} theme={theme} onPaletteChange={setPalette} onToggleMode={toggleMode} onReset={reset} />
      </div>
      <Card className="w-full max-w-sm p-6">
        <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Iniciar sesión">
          <Logo />
          {sessionExpired && <p className="text-sm text-ink-muted">La sesión ha caducado: vuelve a entrar.</p>}
          <Field id="login-username" label="Usuario" autoComplete="username" autoFocus required value={username}
            onChange={(e) => setUsername(e.target.value)} />
          <Field id="login-password" label="Contraseña" type="password" autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)} error={error || undefined} />
          <Button type="submit" disabled={busy || !username || !password}>{busy ? "Entrando…" : "Entrar"}</Button>
        </form>
      </Card>
    </main>
  );
}
