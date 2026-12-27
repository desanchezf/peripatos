import { useQuery } from "@tanstack/react-query";

import { api } from "./api";

/** Crear y editar el catálogo es cosa de staff (grupo de staff o de admin del hub, o usuario local staff). */
export function useIsStaff(): boolean {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<{ is_admin: boolean; is_staff?: boolean }>("/api/me/"), staleTime: Infinity });
  return Boolean(me.data?.is_staff ?? me.data?.is_admin);
}
