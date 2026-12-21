import { useQuery } from "@tanstack/react-query";

import { api } from "./api";

/** Crear y editar el catálogo es cosa de los administradores (grupo de admin del hub o superusuario local). */
export function useIsStaff(): boolean {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<{ is_admin: boolean }>("/api/me/"), staleTime: Infinity });
  return Boolean(me.data?.is_admin);
}
