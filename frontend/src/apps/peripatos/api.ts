/** La API de Peripatos con el cliente de la plantilla (token OIDC o del login local en cada petición). */
import { ApiError, apiErrorMessage, apiFetch } from "../../api/client";
import { getAccessToken } from "../../auth/oidc";

export { ApiError };

/** `json` se envía como JSON; `body` (FormData) tal cual. Los errores llevan un mensaje legible de DRF. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  try {
    return await apiFetch<T>(path, json === undefined ? rest : { ...rest, body: JSON.stringify(json) });
  } catch (error) {
    if (error instanceof ApiError) error.message = apiErrorMessage(error);
    throw error;
  }
}

/** Cabecera para lo que se descarga fuera de `api` (visores de PDF y EPUB). */
export function authHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
