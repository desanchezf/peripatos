/**
 * Fuentes del estilo común (design-system/frontend/theme/fonts.ts, lo copia sync.py desde tokens.json → fonts):
 * Plus Jakarta Sans para títulos y texto, JetBrains Mono para cifras y etiquetas. Las mismas en todas las apps y en el admin.
 */
export const SHARED_FONT_URL = "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap";

/** La portada editorial usa la misma tipografía que el resto. */
export const EDITORIAL_FONT_URL = SHARED_FONT_URL;

/** Fuentes de cada app: todas comparten las del estilo común. useGoogleFont deduplica por href. */
export const APP_FONT_URL: Record<string, string> = new Proxy({} as Record<string, string>, {
  get: () => SHARED_FONT_URL,
});
