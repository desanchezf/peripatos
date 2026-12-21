/** Identidad de la app (respuestas de copier). Lo que cambia por entorno está en config.ts (runtime). */
import type { Mode } from "./theming/ThemeProvider";

export const APP_ID = "peripatos";
export const APP_TITLE = "Peripatos";
/** Ruta base de la app en el router: las pantallas viven bajo /peripatos. */
export const APP_BASE = "/peripatos";

export const APP_THEME: { palette: string; mode: Mode; alternatives: string[]; fixedMode: boolean } = {
  palette: "grafito",
  mode: "dark",
  /** Paletas recomendadas como alternativa (salen primero en el selector). */
  alternatives: [],
  /** true: arranca siempre en `mode`, sin mirar prefers-color-scheme. */
  fixedMode: false,
};
