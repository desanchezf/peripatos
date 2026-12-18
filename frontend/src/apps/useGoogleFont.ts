import { useEffect } from "react";

/** Añade (una sola vez por URL) la hoja de estilos de una fuente de Google Fonts. */
export function useGoogleFont(href: string) {
  useEffect(() => {
    if (document.querySelector(`link[data-ah-font="${href}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.ahFont = href;
    document.head.appendChild(link);
  }, [href]);
}
