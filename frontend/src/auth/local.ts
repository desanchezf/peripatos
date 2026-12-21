/**
 * Login local (authMode "local"): usuario y contraseña contra el backend (`POST /api/auth/login/`), que devuelve un
 * token con los mismos claims que el de OIDC. Se guarda en localStorage hasta que caduca o se cierra la sesión.
 */
export interface LocalSession {
  token: string;
  /** Caducidad, en segundos desde epoch. */
  expiresAt: number;
  user: { sub: string; name?: string; email?: string };
}

const KEY = "hub:local-session";

/** Claims del token (sin validar la firma: eso lo hace el backend). */
function claimsOf(token: string): Record<string, unknown> {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload.padEnd(payload.length + ((4 - (payload.length % 4)) % 4), "=")));
  } catch {
    return {};
  }
}

export function sessionFromToken(token: string, expiresAt: number): LocalSession {
  const c = claimsOf(token);
  const name = (c.name as string) || (c.preferred_username as string) || undefined;
  return { token, expiresAt, user: { sub: String(c.sub ?? ""), name, email: (c.email as string) || undefined } };
}

export function loadSession(now: number = Date.now() / 1000): LocalSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    const session = raw ? (JSON.parse(raw) as LocalSession) : null;
    return session && session.expiresAt > now + 30 ? session : null;
  } catch {
    return null;
  }
}

export function saveSession(session: LocalSession | null): void {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    else localStorage.removeItem(KEY);
  } catch {
    // Sin localStorage: la sesión dura lo que la pestaña.
  }
}
