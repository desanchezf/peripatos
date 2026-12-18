import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Moon, RotateCcw, Sun } from "lucide-react";

import { APP_THEME } from "../app.config";
import type { AppId, Theme } from "./ThemeProvider";
import { PALETTES } from "../theme/palettes";
import "./ThemeSwitcher.css";

export interface PaletteEntry {
  id: string;
  name: string;
  source?: string;
  /** Muestras del selector (valores de la paleta, en src/theme/palettes.ts). */
  swatches: Record<string, string>;
}

const PALETTE_ORDER = PALETTES.map((p) => p.id);

function orderedPalettes(): PaletteEntry[] {
  const byId = new Map(PALETTES.map((p) => [p.id, p]));
  const order = [APP_THEME.palette, ...APP_THEME.alternatives, ...PALETTE_ORDER];
  const seen = new Set<string>();
  const ordered: PaletteEntry[] = [];
  for (const id of order) {
    const palette = byId.get(id);
    if (palette && !seen.has(id)) {
      seen.add(id);
      ordered.push(palette);
    }
  }
  return ordered;
}

function Swatches({ swatches }: { swatches: Record<string, string> }) {
  return (
    <span className="ah-theme-switcher__swatches" aria-hidden="true">
      {Object.values(swatches).map((hex) => (
        <i key={hex} style={{ background: hex }} />
      ))}
    </span>
  );
}

export interface ThemeSwitcherProps {
  app: AppId;
  theme: Theme;
  onPaletteChange: (palette: string) => void;
  onToggleMode: () => void;
  onReset: () => void;
}

export function ThemeSwitcher({ theme, onPaletteChange, onToggleMode, onReset }: ThemeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const palettes = orderedPalettes();
  const current = palettes.find((p) => p.id === theme.palette) ?? palettes[0];

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="ah-theme-switcher" ref={rootRef}>
      <button
        type="button"
        className="ah-theme-switcher__trigger"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <Swatches swatches={current.swatches} />
        <span>{current.name}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>

      <button
        type="button"
        className="ah-theme-switcher__icon-btn"
        onClick={onToggleMode}
        aria-pressed={theme.mode === "dark"}
        aria-label={theme.mode === "light" ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
        title={theme.mode === "light" ? "Modo oscuro" : "Modo claro"}
      >
        {theme.mode === "light" ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
      </button>

      <button
        type="button"
        className="ah-theme-switcher__icon-btn"
        onClick={onReset}
        aria-label="Restablecer tema por defecto"
        title="Restablecer"
      >
        <RotateCcw size={16} aria-hidden="true" />
      </button>

      {open && (
        <ul className="ah-theme-switcher__menu" role="listbox" aria-label="Paleta de color">
          {palettes.map((palette) => {
            const selected = palette.id === theme.palette;
            return (
              <li key={palette.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className="ah-theme-switcher__option"
                  onClick={() => {
                    onPaletteChange(palette.id);
                    setOpen(false);
                  }}
                >
                  <Swatches swatches={palette.swatches} />
                  <span>{palette.name}</span>
                  {selected && <Check size={16} aria-hidden="true" className="ah-theme-switcher__check" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
