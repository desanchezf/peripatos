import { UserManager, WebStorageStateStore, type User } from "oidc-client-ts";

import { config, type RuntimeConfig } from "../config";

/** Token de acceso vigente, para el cliente de la API (lo mantiene AuthProvider). */
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

let manager: UserManager | null = null;

/** Authorization Code + PKCE contra el IdP de platform (Authentik). Null en modo "dev". */
export function getUserManager(cfg: RuntimeConfig = config): UserManager | null {
  if (cfg.authMode !== "oidc") return null;
  if (!manager) {
    const origin = window.location.origin;
    manager = new UserManager({
      authority: cfg.oidcIssuer,
      client_id: cfg.oidcClientId,
      redirect_uri: `${origin}/auth/callback`,
      post_logout_redirect_uri: `${origin}/`,
      response_type: "code",
      scope: cfg.oidcScope,
      automaticSilentRenew: true,
      userStore: new WebStorageStateStore({ store: window.sessionStorage }),
    });
  }
  return manager;
}

export type { User };
