import { Bot, BookOpen, FlaskConical, LayoutDashboard, ListChecks, Map, Route } from "lucide-react";

import { APP_BASE } from "../../app.config";
import type { AppSection } from "../AppShell";

/** Secciones de la barra lateral (y su ruta en App.tsx). */
export const SECTIONS: AppSection[] = [
  { to: APP_BASE, label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: `${APP_BASE}/readings`, label: "Lecturas", icon: BookOpen },
  { to: `${APP_BASE}/quizzes`, label: "Cuestionarios", icon: ListChecks },
  { to: `${APP_BASE}/labs`, label: "Laboratorios", icon: FlaskConical },
  { to: `${APP_BASE}/roadmap`, label: "Roadmap", icon: Map },
  { to: `${APP_BASE}/paths`, label: "Trayectorias", icon: Route },
  // Chat con el modelo, que consulta y guarda datos con las herramientas MCP de la app (backend: peripatos/mcp_tools.py)
  { to: `${APP_BASE}/asistente`, label: "Asistente", icon: Bot },
];
