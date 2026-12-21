/**
 * Configuración de runtime: la escribe nginx en /config.js al arrancar el contenedor a partir de las variables de
 * entorno (OIDC_ISSUER, OIDC_CLIENT_ID, AUTH_MODE), así la misma imagen sirve para cualquier entorno.
 * En desarrollo (Vite) se usa public/config.js o las variables VITE_*.
 */
export interface RuntimeConfig {
  /** "oidc": login contra el IdP de platform; "local": usuario y contraseña de la app (POST /api/auth/login/);
   * "dev": sin login (el backend usa AUTH_DEV_SUB, solo con DEBUG). */
  authMode: "oidc" | "local" | "dev";
  oidcIssuer: string;
  oidcClientId: string;
  oidcScope: string;
}

declare global {
  interface Window {
    __APP_CONFIG__?: Partial<RuntimeConfig>;
  }
}

export function loadConfig(source: Partial<RuntimeConfig> | undefined = globalThis.window?.__APP_CONFIG__): RuntimeConfig {
  const env = import.meta.env;
  const authMode = source?.authMode || env.VITE_AUTH_MODE || "oidc";
  return {
    authMode: authMode === "dev" || authMode === "local" ? authMode : "oidc",
    oidcIssuer: source?.oidcIssuer || env.VITE_OIDC_ISSUER || "",
    oidcClientId: source?.oidcClientId || env.VITE_OIDC_CLIENT_ID || "",
    oidcScope: source?.oidcScope || "openid profile email offline_access",
  };
}

export const config = loadConfig();
