import { useSyncExternalStore } from "react";
import type { Mode } from "../../theming/ThemeProvider";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette', 'data-mode'] })
  return () => observer.disconnect()
}

const read = () => `${document.documentElement.dataset.palette ?? ''}|${document.documentElement.dataset.mode ?? 'light'}`

/** Tema actual (lo cambia el selector del marco de la plantilla): para lo que no se pinta con CSS, como el EPUB. */
export function useTheme(): { palette: string; mode: Mode } {
  const [palette, mode] = useSyncExternalStore(subscribe, read).split('|')
  return { palette, mode: mode as Mode }
}
