import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { ChevronDown, LogOut, PanelLeftClose, PanelLeftOpen, Shield, UserRound } from "lucide-react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";

import { APP_BASE } from "../app.config";
import { useAuth } from "../auth/AuthContext";
import { config } from "../config";
import { ThemeSwitcher, useAppTheme } from "../theming";
import type { AppId } from "../theming";
import { APP_FONT_URL, APP_LABEL } from "./fonts";
import "../theme/typography.css";
import "./AppShell.css";
import "../theme/identity.css";
import { ProjectSwitcher } from "./ProjectSwitcher";
import { syncSubscription } from "./push";
import { useGoogleFont } from "./useGoogleFont";

/* Fichero del design system común (design-system/frontend/apps/AppShell.tsx): lo copia design-system/sync.py. */

export interface AppSection {
  to: string;
  label: string;
  icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
  /** Para la sección índice (path="." / end). */
  end?: boolean;
  /** Grupo de la barra lateral (en el orden en que aparece). Sin grupo: «Menú». */
  group?: string;
  /** Enlace fuera de la app (admin de Django, Grafana…): `to` es una URL y se abre en otra pestaña. */
  external?: boolean;
}

export interface AppShellProps {
  app: AppId;
  /** Funcionalidades de la app: si se pasa, se muestra la barra lateral y el
   * contenido viene de <Outlet /> (rutas anidadas). Si no, de `children`
   * (Landing: página única, sin lateral). */
  sections?: AppSection[];
  children?: ReactNode;
  /** Escritorio: contenido de la barra lateral encima de las secciones (buscador…). */
  sidebarTop?: ReactNode;
  /** Escritorio: contenido propio de un grupo, debajo de sus secciones (p. ej. el árbol de notas en «Notas»). Un grupo
   * puede no tener secciones y solo este contenido. */
  groupContent?: Record<string, ReactNode>;
  /** Orden de los grupos. Sin él, el de aparición en `sections` (y después los de `groupContent`). */
  groupOrder?: string[];
  /** Escritorio: cada grupo se pliega pulsando su etiqueta (se recuerda entre visitas). */
  collapsibleGroups?: boolean;
  /** Botones de la cabecera, antes del selector de tema. */
  actions?: ReactNode;
  /** Botón al admin de Django en la cabecera (`/admin/`, que el frontal reenvía al backend). `false` lo oculta (p. ej.
   * para quien no es staff). */
  adminUrl?: string | false;
  /** Encima del contenido, bajo la cabecera (pestañas). */
  contentTop?: ReactNode;
  /** Escritorio: panel a la derecha del contenido (asistente). */
  aside?: ReactNode;
  /** Barra lateral plegada, si la controla la app (atajos de teclado). Sin esto la gestiona el marco. */
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
}

const DEFAULT_GROUP = "Menú";

function groupSections(sections: AppSection[], extra: string[], order?: string[]): [string, AppSection[]][] {
  const groups = new Map<string, AppSection[]>();
  for (const g of order ?? []) groups.set(g, []);
  for (const s of sections) {
    const g = s.group ?? DEFAULT_GROUP;
    groups.set(g, [...(groups.get(g) ?? []), s]);
  }
  for (const g of extra) if (!groups.has(g)) groups.set(g, []);
  return [...groups];
}

function readFolded(key: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]") as string[];
  } catch {
    return [];
  }
}

const SIDEBAR_KEY = "ah-sidebar-collapsed";

function Brand({ app, compact = false }: { app: AppId; compact?: boolean }) {
  return (
    <div className="ah-app-shell__identity">
      <Link to="/" className="ah-app-shell__mark" aria-label="Volver al índice" title="Índice">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={22} height={22} className="ah-logo" />
      </Link>
      {!compact && <span className="ah-app-shell__brand">{APP_LABEL[app]}</span>}
    </div>
  );
}

export function AppShell({
  app, sections, children, sidebarTop, groupContent = {}, groupOrder, collapsibleGroups = false, actions: extraActions, adminUrl = "/admin/", contentTop, aside, collapsed: controlled, onCollapsedChange,
}: AppShellProps) {
  const { theme, setPalette, toggleMode, reset } = useAppTheme(app);
  const { isAuthenticated, logout, user } = useAuth();
  // Cada app tiene su forma de usuario: OIDC (name, email, sub) o sesión de Django (username)
  const who = user as { name?: string; username?: string; email?: string; sub?: string } | null;
  const userLabel = who?.name || who?.username || who?.email || who?.sub || "";
  useGoogleFont(APP_FONT_URL[app]);

  useEffect(() => {
    document.title = APP_LABEL[app];
  }, [app]);

  // Push: si este navegador ya estaba suscrito, se vuelve a dar de alta con el usuario de esta sesión.
  useEffect(() => {
    if (isAuthenticated) void syncSubscription();
  }, [isAuthenticated]);

  // Escritorio: barra lateral plegable (solo iconos); se recuerda entre visitas.
  const [ownCollapsed, setOwnCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  });
  const collapsed = controlled ?? ownCollapsed;

  // Grupos plegados (solo con collapsibleGroups); con la barra en iconos se ven todos.
  const foldedKey = `ah-sidebar-folded:${app}`;
  const [folded, setFolded] = useState<string[]>(() => readFolded(foldedKey));
  const toggleGroup = (group: string) => setFolded((f) => {
    const next = f.includes(group) ? f.filter((g) => g !== group) : [...f, group];
    try {
      localStorage.setItem(foldedKey, JSON.stringify(next));
    } catch {
      // Sin localStorage: se pliega igual, solo que no se recuerda.
    }
    return next;
  });
  const toggleSidebar = () => {
    if (controlled !== undefined) return onCollapsedChange?.(!controlled);
    setOwnCollapsed((c) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1");
      } catch {
        // Sin localStorage: se pliega igual, solo que no se recuerda.
      }
      return !c;
    });
  };

  // Móvil: el menú es una fila de píldoras con scroll; la sección activa se centra para que se vea.
  const navRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>(".is-active");
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2 });
  }, [pathname]);

  const actions = (
    <div className="ah-app-shell__actions">
      {extraActions}
      <ProjectSwitcher />
      {adminUrl && isAuthenticated && (
        <a className="ah-app-shell__round-btn" href={adminUrl} aria-label="Administración (Django)" title="Administración (Django)">
          <Shield size={18} aria-hidden />
        </a>
      )}
      <ThemeSwitcher app={app} theme={theme} onPaletteChange={setPalette} onToggleMode={toggleMode} onReset={reset} />
      {isAuthenticated && userLabel && (
        <Link to={`${APP_BASE}/cuenta`} className="ah-app-shell__user" aria-label={`Mi cuenta (${userLabel})`} title={`Mi cuenta · ${config.authMode === "dev" ? "modo dev: sin login (AUTH_MODE=dev)" : who?.email && who.email !== userLabel ? `${userLabel} · ${who.email}` : `sesión iniciada como ${userLabel}`}`}>
          <UserRound size={16} aria-hidden />
          <span className="ah-app-shell__user-name">{userLabel}</span>
        </Link>
      )}
      {/* En modo dev no hay sesión que cerrar: el usuario es siempre AUTH_DEV_SUB */}
      {isAuthenticated && config.authMode !== "dev" && (
        <button type="button" className="ah-app-shell__round-btn" onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión">
          <LogOut size={18} aria-hidden />
        </button>
      )}
    </div>
  );

  if (!sections) {
    return (
      <div className="ah-app-shell">
        <header className="ah-app-shell__header">
          <Brand app={app} />
          {actions}
        </header>
        <main className="ah-app-shell__main">{children}</main>
      </div>
    );
  }

  return (
    <div className="ah-app-shell">
      <div className="ah-app-shell__body">
        <nav className={`ah-app-shell__sidebar${collapsed ? " is-collapsed" : ""}`} aria-label="Funcionalidades">
          <div className="ah-app-shell__side-head">
            <Brand app={app} compact={collapsed} />
            <button type="button" className="ah-app-shell__collapse" onClick={toggleSidebar}
              aria-label={collapsed ? "Desplegar el menú" : "Plegar el menú"} title={collapsed ? "Desplegar el menú" : "Plegar el menú"}>
              {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
            </button>
          </div>
          <div ref={navRef} className="ah-app-shell__side-links">
            {sidebarTop && !collapsed && <div className="ah-app-shell__side-extra">{sidebarTop}</div>}
            {groupSections(sections, Object.keys(groupContent), groupOrder).map(([group, items]) => {
              const isFolded = collapsibleGroups && !collapsed && folded.includes(group);
              return (
                <div key={group} className={`ah-app-shell__side-group${isFolded ? " is-folded" : ""}`}>
                  {collapsibleGroups ? (
                    <button type="button" className="ah-app-shell__side-section is-toggle" aria-expanded={!isFolded}
                      onClick={() => toggleGroup(group)}>
                      <span>{group}</span>
                      <ChevronDown size={14} aria-hidden={true} />
                    </button>
                  ) : (
                    <span className="ah-app-shell__side-section" aria-hidden>{group}</span>
                  )}
                  {items.map(({ to, label, icon: Icon, end, external }) => {
                    const body = (
                      <>
                        <Icon size={18} aria-hidden={true} />
                        <span className="ah-app-shell__side-label">{label}</span>
                      </>
                    );
                    const a11y = { title: collapsed ? label : undefined, "aria-label": collapsed ? label : undefined };
                    return external ? (
                      <a key={to} href={to} target="_blank" rel="noreferrer" className="ah-app-shell__side-link" {...a11y}>
                        {body}
                      </a>
                    ) : (
                      <NavLink
                        key={to}
                        to={to}
                        end={end}
                        {...a11y}
                        className={({ isActive }) => `ah-app-shell__side-link${isActive ? " is-active" : ""}`}
                      >
                        {body}
                      </NavLink>
                    );
                  })}
                  {groupContent[group] && !collapsed && <div className="ah-app-shell__side-extra">{groupContent[group]}</div>}
                </div>
              );
            })}
          </div>
        </nav>
        <div className="ah-app-shell__content">
          <header className="ah-app-shell__topbar">
            <span className="ah-app-shell__topbar-brand"><Brand app={app} /></span>
            {actions}
          </header>
          {contentTop}
          <main className="ah-app-shell__main">
            <Outlet />
          </main>
        </div>
        {aside && <aside className="ah-app-shell__aside">{aside}</aside>}
      </div>
    </div>
  );
}
