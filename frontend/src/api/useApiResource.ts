import { useCallback, useEffect, useRef, useState } from "react";
import { apiErrorMessage, apiGet, type Paginated } from "./client";

export interface ResourceState<T> {
  data: T;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export interface ResourceOptions {
  /** Cada cuánto se vuelve a pedir en segundo plano (ms); `false` = solo al abrir y con `reload()`. */
  refresh?: number | false;
}

/** Los datos nuevos del backend (tareas programadas, admin, asistente) aparecen sin recargar la página. */
export const REFRESH_MS = 10_000;

/**
 * Pide `path` al montar y con `reload()` (mostrando «cargando» y el error), y además lo vuelve a pedir
 * en segundo plano cada `refresh` ms mientras la pestaña está visible y al volver a ella. Lo de segundo
 * plano es silencioso: sin «cargando», un fallo no borra lo que ya hay y solo se actualiza si cambia.
 */
function useResource<R, T>(path: string | null, initial: T, transform: (res: R) => T,
                           options?: ResourceOptions): ResourceState<T> {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(path !== null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const last = useRef<string | null>(null);
  const inFlight = useRef(false);
  const transformRef = useRef(transform);
  transformRef.current = transform;
  const refresh = options?.refresh ?? REFRESH_MS;

  const apply = useCallback((res: R) => {
    const text = JSON.stringify(res);
    if (text === last.current) return; // sin cambios: ni re-render ni componentes que se reinician
    last.current = text;
    setData(transformRef.current(res));
  }, []);

  // Carga visible: al abrir, al cambiar de ruta y con reload().
  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    last.current = null;
    inFlight.current = true;
    setLoading(true);
    setError(null);
    apiGet<R>(path)
      .then((res) => {
        if (!cancelled) apply(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(apiErrorMessage(err));
      })
      .finally(() => {
        inFlight.current = false;
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      inFlight.current = false;
    };
  }, [path, nonce, apply]);

  // Recarga silenciosa en segundo plano.
  useEffect(() => {
    if (!path || refresh === false) return;
    let cancelled = false;
    const tick = () => {
      if (inFlight.current || document.visibilityState !== "visible") return;
      inFlight.current = true;
      apiGet<R>(path)
        .then((res) => {
          if (!cancelled) {
            apply(res);
            setError(null);
          }
        })
        .catch(() => {
          // Un fallo puntual (red, reinicio del backend) no borra lo que se ve; el 401 ya lo gestiona el cliente.
        })
        .finally(() => {
          inFlight.current = false;
        });
    };
    const timer = window.setInterval(tick, refresh);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [path, refresh, apply]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data, loading, error, reload };
}

const listResults = <T,>(res: Paginated<T> | T[]) => (Array.isArray(res) ? res : res.results);
const identity = <T,>(res: T) => res;

/** GET a una lista paginada de DRF (o un array plano). `path` null = no pedir nada todavía. */
export function useApiList<T>(path: string | null, options?: ResourceOptions): ResourceState<T[]> {
  return useResource<Paginated<T> | T[], T[]>(path, [], listResults, options);
}

/** GET a un recurso único (p.ej. /profile/). */
export function useApiOne<T>(path: string | null, options?: ResourceOptions): ResourceState<T | null> {
  return useResource<T, T | null>(path, null, identity, options);
}
