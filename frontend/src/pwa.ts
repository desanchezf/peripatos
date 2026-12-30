/**
 * WebApp (instalable desde «Añadir a pantalla de inicio»): registra el service worker (public/sw.js) y mantiene
 * <meta name="theme-color"> con el fondo del tema, que es el color de la barra de estado del sistema.
 *
 * El service worker solo se registra en producción (en `vite dev` cachearía los módulos) y en un contexto seguro
 * (HTTPS o localhost): iOS no lo permite de otra forma.
 */

/** El color de fondo calculado del <body> (var(--bg) del tema), o null si aún no tiene. */
export function backgroundColor(doc: Document = document): string | null {
  if (!doc.body) return null;
  const color = getComputedStyle(doc.body).backgroundColor;
  // Sin fondo, el navegador da transparente (no es un valor de estilo).
  return color && color !== "rgba(0, 0, 0, 0)" && color !== "transparent" ? color : null; // theming-ignore
}

export function syncThemeColor(doc: Document = document): void {
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const color = backgroundColor(doc);
  if (meta && color && meta.content !== color) meta.content = color;
}

export function registerServiceWorker(nav: Navigator = navigator, secure = window.isSecureContext): boolean {
  if (!import.meta.env.PROD || !secure || !("serviceWorker" in nav)) return false;
  window.addEventListener("load", () => {
    nav.serviceWorker.register("/sw.js").catch(() => {
      // Sin service worker la app funciona igual (solo no abre sin red): no hay nada que avisar.
    });
  });
  return true;
}

export function installPwa(doc: Document = document): void {
  registerServiceWorker();
  syncThemeColor(doc);
  // El tema (paleta y modo claro/oscuro) se cambia con atributos de <html>: se sigue con un observer.
  new MutationObserver(() => syncThemeColor(doc)).observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["data-palette", "data-mode", "class", "style"],
  });
}
