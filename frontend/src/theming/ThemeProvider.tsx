import { useEffect, useState } from "react";

import { APP_ID, APP_THEME } from "../app.config";
import { PALETTES } from "../theme/palettes";

export type AppId = string;
export type Mode = "light" | "dark";

export interface Theme {
  palette: string;
  mode: Mode;
}

/** Paleta y modo por defecto de la app (copier: theme, theme_mode). Cualquier otra paleta es elegible en el selector. */
export const APP_DEFAULTS: Record<AppId, [palette: string, mode: Mode]> = {
  [APP_ID]: [APP_THEME.palette, APP_THEME.mode],
};

function storageKey(app: AppId) {
  return `hub-theme:v2:${app}`;
}

function readStoredTheme(app: AppId): Theme | null {
  try {
    const raw = localStorage.getItem(storageKey(app));
    if (!raw) return null;
    const stored = JSON.parse(raw) as Theme;
    // Una paleta que ya no existe (se quitó del design system) vuelve a la de la app, conservando el modo
    if (!PALETTES.some((p) => p.id === stored.palette)) return { ...stored, palette: APP_THEME.palette };
    return stored;
  } catch {
    return null;
  }
}

function prefersDarkMode(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function initialTheme(app: AppId): Theme {
  const stored = readStoredTheme(app);
  if (stored) return stored;
  const [palette, defaultMode] = APP_DEFAULTS[app] ?? [APP_THEME.palette, APP_THEME.mode];
  if (APP_THEME.fixedMode) return { palette, mode: defaultMode };
  const mode: Mode = typeof window === "undefined" ? defaultMode : prefersDarkMode() ? "dark" : "light";
  return { palette, mode };
}

/**
 * Fija `data-app`/`data-palette`/`data-mode` en <html> (src/theme/tokens.css reacciona a ellos) y guarda la elección en
 * localStorage. Si el usuario nunca eligió modo, arranca según `prefers-color-scheme`.
 */
export function useAppTheme(app: AppId = APP_ID) {
  const [theme, setTheme] = useState<Theme>(() => initialTheme(app));

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.app = app;
    html.dataset.palette = theme.palette;
    html.dataset.mode = theme.mode;
    try {
      localStorage.setItem(storageKey(app), JSON.stringify(theme));
    } catch {
      // localStorage no disponible: se pierde la persistencia, no la app.
    }
  }, [app, theme]);

  return {
    theme,
    setPalette: (palette: string) => setTheme((t) => ({ ...t, palette })),
    setMode: (mode: Mode) => setTheme((t) => ({ ...t, mode })),
    toggleMode: () => setTheme((t) => ({ ...t, mode: t.mode === "light" ? "dark" : "light" })),
    reset: () => setTheme({ palette: APP_THEME.palette, mode: APP_THEME.mode }),
  };
}
