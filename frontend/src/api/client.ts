import { getAccessToken } from "../auth/oidc";

/** Se emite cuando el backend rechaza el token (caducado o revocado): AuthProvider cierra la sesión y
 * RequireAuth vuelve a pedir login al IdP. */
export const UNAUTHORIZED_EVENT = "hub:unauthorized";

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(status: number, data: unknown) {
    super(typeof data === "string" ? data : JSON.stringify(data));
    this.status = status;
    this.data = data;
  }
}

/** Mensaje legible a partir de un error de DRF (dict de listas, o {detail}). */
export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Error de red";
  const data = error.data;
  if (typeof data === "string") return data;
  if (data && typeof data === "object") {
    const parts = Object.entries(data as Record<string, unknown>).map(([field, value]) => {
      const text = Array.isArray(value) ? value.join(" ") : String(value);
      return field === "detail" || field === "non_field_errors" ? text : `${field}: ${text}`;
    });
    if (parts.length) return parts.join(" · ");
  }
  return STATUS_MESSAGES[error.status] ?? `Error ${error.status}`;
}

/** Errores que no vienen de la API sino del proxy (nginx), con una página HTML en vez de JSON. */
const STATUS_MESSAGES: Record<number, string> = {
  413: "El fichero es demasiado grande para el servidor.",
  502: "El servidor no responde. Prueba de nuevo en un momento.",
  504: "El servidor ha tardado demasiado en responder.",
};

export async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (!isFormData && init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
  if (response.status === 204) return undefined as T;

  const text = await response.text();
  // Un error del proxy llega como HTML: sin datos, apiErrorMessage explica el código
  const data = response.ok ? (text ? JSON.parse(text) : undefined) : parseOrNothing(text);
  if (response.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  if (!response.ok) throw new ApiError(response.status, data);
  return data as T;
}

function parseOrNothing(text: string): unknown {
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

function asBody(body: unknown): BodyInit | undefined {
  if (body === undefined) return undefined;
  if (typeof FormData !== "undefined" && body instanceof FormData) return body;
  return JSON.stringify(body);
}

export const apiGet = <T>(path: string) => apiFetch<T>(path);
export const apiPost = <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: "POST", body: asBody(body) });
export const apiPatch = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: "PATCH", body: asBody(body) });
export const apiDelete = (path: string) => apiFetch<void>(path, { method: "DELETE" });

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** Descarga un fichero de la API (p. ej. un PDF) con el token, que un enlace normal no manda. */
export async function apiDownload(path: string, fallbackName: string): Promise<void> {
  const token = getAccessToken();
  const response = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) {
    const text = await response.text();
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch {
      // no es JSON: se queda el texto
    }
    throw new ApiError(response.status, data);
  }
  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
