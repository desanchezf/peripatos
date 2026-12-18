/** Identidad de la app, como en las apps de la plantilla (frontend-template: app.config.ts). */
import type { Mode } from "./theming/ThemeProvider";

export const APP_ID = "peripatos";
export const APP_TITLE = "Peripatos";
export const APP_BASE = "";

export const APP_THEME: { palette: string; mode: Mode; alternatives: string[]; fixedMode: boolean } = {
  palette: "grafito",
  mode: "dark",
  /** Paletas recomendadas como alternativa (salen primero en el selector). */
  alternatives: [],
  /** true: arranca siempre en `mode`, sin mirar prefers-color-scheme. */
  fixedMode: false,
};
