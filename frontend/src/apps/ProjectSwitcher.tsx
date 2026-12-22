import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, LayoutGrid } from "lucide-react";

import { APP_ID } from "../app.config";
import "./ProjectSwitcher.css";

/* Fichero del design system común (design-system/frontend/apps/ProjectSwitcher.tsx): lo copia design-system/sync.py.
 *
 * Índice de los proyectos en la cabecera (a la izquierda del botón del admin): salta a otra app, con un LED que dice
 * si está levantada. Cada app se sirve en su puerto (los de orq) en la misma máquina que esta, así que la URL es el
 * host de la página con el puerto de la app. El LED pide el /healthz del nginx de la app (sin CORS: basta con que
 * conteste) al abrir el menú y cada 30 s mientras está abierto. */

export interface Project {
  id: string;
  name: string;
  port: number;
  base: string;
}

export const PROJECTS: Project[] = [
  { id: "zero-toil", name: "Zero Toil", port: 5173, base: "/" },
  { id: "fin", name: "Fin Tracker", port: 5178, base: "/fin" },
  { id: "betting", name: "Betting Tracker", port: 5174, base: "/betting" },
  { id: "gym", name: "Gym Tracker", port: 5175, base: "/gym" },
  { id: "car", name: "Maintenance Tracker", port: 5176, base: "/car" },
  { id: "peripatos", name: "Peripatos", port: 5179, base: "/peripatos" },
  { id: "cv", name: "AI CV", port: 5177, base: "/cv" },
];

type Status = "up" | "down" | "checking";

const origin = (p: Project) => `${window.location.protocol}//${window.location.hostname}:${p.port}`;
export const projectUrl = (p: Project) => `${origin(p)}${p.base}`;

async function ping(p: Project): Promise<Status> {
  if (p.id === APP_ID) return "up";
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2500);
  try {
    await fetch(`${origin(p)}/healthz`, { mode: "no-cors", cache: "no-store", signal: controller.signal });
    return "up";
  } catch {
    return "down";
  } finally {
    window.clearTimeout(timer);
  }
}

const LABEL: Record<Status, string> = { up: "levantado", down: "parado", checking: "comprobando" };

export function ProjectSwitcher() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const root = useRef<HTMLDivElement>(null);
  const current = PROJECTS.find((p) => p.id === APP_ID);

  const check = useCallback(() => {
    setStatus((s) => Object.fromEntries(PROJECTS.map((p) => [p.id, s[p.id] ?? "checking"])));
    for (const p of PROJECTS) void ping(p).then((st) => setStatus((s) => ({ ...s, [p.id]: st })));
  }, []);

  useEffect(() => {
    if (!open) return;
    check();
    const timer = window.setInterval(check, 30_000);
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, check]);

  return (
    <div className="ah-projects" ref={root}>
      <button
        type="button"
        className="ah-projects__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Proyectos"
        title="Ir a otro proyecto"
        onClick={() => setOpen((o) => !o)}
      >
        <LayoutGrid size={18} aria-hidden />
        <span className="ah-projects__current">{current?.name ?? "Proyectos"}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <ul className="ah-projects__menu" role="menu" aria-label="Proyectos">
          {PROJECTS.map((p) => {
            const st = status[p.id] ?? "checking";
            const here = p.id === APP_ID;
            return (
              <li key={p.id} role="none">
                <a
                  role="menuitem"
                  className={`ah-projects__item${here ? " is-current" : ""}`}
                  href={projectUrl(p)}
                  aria-current={here ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <img className="ah-projects__icon" src={`${origin(p)}/favicon.svg`} alt="" width={20} height={20} />
                  <span className="ah-projects__name">{p.name}</span>
                  <span className={`ah-projects__led is-${st}`} role="img" aria-label={LABEL[st]} title={`${LABEL[st]} · puerto ${p.port}`} />
                  {here && <Check size={14} aria-hidden className="ah-projects__check" />}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
