import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cx } from "./cx";
import "./dashboard.css";

/** Cabecera de página: ruta («Betting › Resumen»), título, subtítulo y acciones a la derecha. */
export function PageHeader({ crumbs, title, subtitle, actions }: {
  crumbs?: string[];
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="ah-page-head">
      <div className="min-w-0">
        {crumbs && crumbs.length > 0 && (
          <nav className="ah-page-head__crumbs" aria-label="Ruta">
            {crumbs.map((c, i) => (
              <span key={c} className="inline-flex items-center gap-1.5">
                {i > 0 && <ChevronRight size={14} aria-hidden />}
                {i === crumbs.length - 1 ? <b>{c}</b> : c}
              </span>
            ))}
          </nav>
        )}
        <h2 className="ah-page-head__title">{title}</h2>
        {subtitle && <p className="ah-page-head__subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="ah-page-head__actions">{actions}</div>}
    </header>
  );
}

export type Tone = "pos" | "neg" | "warn" | "primary" | "neutral";

/** Cifra principal: icono y etiqueta, valor grande, una línea de contexto y un minigráfico opcional. */
export function KpiCard({ icon, label, value, sub, corner, chart }: {
  icon?: ReactNode;
  label: string;
  value: string;
  /** Contexto bajo la cifra; dentro, <Delta> para la comparación con signo y color. */
  sub?: ReactNode;
  /** Arriba a la derecha (p. ej. una píldora con la variación). */
  corner?: ReactNode;
  chart?: ReactNode;
}) {
  return (
    <section className="ah-kpi" aria-label={label}>
      <div className="ah-kpi__head">
        <span className="ah-kpi__label">{icon && <span className="ah-kpi__icon">{icon}</span>}{label}</span>
        {corner}
      </div>
      <p className={cx("ah-kpi__value", value.length > 10 && "is-long")} title={value}>{value}</p>
      {sub && <p className="ah-kpi__sub">{sub}</p>}
      {chart && <div className="ah-kpi__chart">{chart}</div>}
    </section>
  );
}

/** Variación con signo: el color acompaña al signo, nunca lo sustituye. */
export function Delta({ value, text }: { value: number | null | undefined; text: string }) {
  if (value == null) return <span>{text}</span>;
  return <span className={value > 0 ? "is-pos" : value < 0 ? "is-neg" : undefined}>{text}</span>;
}

/** Barras de una serie en el tiempo; la última, en el color principal. Valores negativos en rojo. */
export function SparkBars({ values, label }: { values: number[]; label: string }) {
  if (values.length === 0) return null;
  const max = Math.max(...values.map(Math.abs), 1e-9);
  return (
    <div className="ah-spark" role="img" aria-label={label}>
      {values.map((v, i) => (
        <i key={i} className={cx(i === values.length - 1 && "is-last", v < 0 && i !== values.length - 1 && "is-neg")}
          style={{ height: `${Math.max(8, (Math.abs(v) / max) * 100)}%` }} />
      ))}
    </div>
  );
}

/** Puntos en orden (acierto / fallo / neutro). */
export function DotStrip({ items, label }: { items: ("pos" | "neg" | "neutral")[]; label: string }) {
  return (
    <div className="ah-dots" role="img" aria-label={label}>
      {items.map((t, i) => <i key={i} className={t === "neutral" ? undefined : `is-${t}`} />)}
    </div>
  );
}

/** Barra de progreso de 0 a 1. */
export function ProgressBar({ value, tone, label }: { value: number; tone?: Tone; label: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={cx("ah-progress", tone && tone !== "primary" && tone !== "neutral" && `is-${tone}`)}
      role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Estado en píldora suave. El texto dice el estado («Pendiente», «Ganada»): el color solo lo refuerza. */
export function StatusPill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("ah-pill", tone !== "neutral" && `ah-pill--${tone}`)}>{children}</span>;
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  count?: number;
}

/** Título de bloque, pestañas y, a la derecha, filtros o acciones. */
export function TabBar<T extends string>({ title, tabs, value, onChange, right }: {
  title?: string;
  tabs: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  right?: ReactNode;
}) {
  return (
    <div className="ah-tabbar">
      <div className="ah-tabbar__left">
        {title && <h3 className="ah-tabbar__title">{title}</h3>}
        <div role="tablist" className="flex flex-wrap gap-1">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={t.id === value} className="ah-tab" onClick={() => onChange(t.id)}>
              {t.icon}{t.label}{t.count != null && <span className="ah-count">{t.count}</span>}
            </button>
          ))}
        </div>
      </div>
      {right && <div className="ah-tabbar__right">{right}</div>}
    </div>
  );
}

export function Board({ children }: { children: ReactNode }) {
  return <div className="ah-board">{children}</div>;
}

/** Columna del tablero: título con icono y contador, sus tarjetas y un «+ Añadir» opcional al pie. */
export function BoardColumn({ icon, title, count, empty, add, children }: {
  icon?: ReactNode;
  title: string;
  count?: number;
  empty?: string;
  add?: { label: string; to?: string; onClick?: () => void };
  children?: ReactNode;
}) {
  const hasItems = Array.isArray(children) ? children.some(Boolean) : Boolean(children);
  return (
    <section className="ah-col" aria-label={title}>
      <div className="ah-col__head">
        {icon}<span>{title}</span>{count != null && <span className="ah-count">{count}</span>}
      </div>
      {hasItems ? children : empty && <p className="ah-col__empty">{empty}</p>}
      {add && (add.to
        ? <Link to={add.to} className="ah-col__add">+ {add.label}</Link>
        : <button type="button" className="ah-col__add" onClick={add.onClick}>+ {add.label}</button>)}
    </section>
  );
}

/** Tarjeta de un elemento del tablero. Con `to`, toda la tarjeta es un enlace. */
export function ItemCard({ icon, category, status, title, value, valueNote, progress, footLeft, footRight, to, actions }: {
  icon?: ReactNode;
  category: string;
  status?: ReactNode;
  title: ReactNode;
  value?: ReactNode;
  valueNote?: string;
  progress?: ReactNode;
  footLeft?: ReactNode;
  footRight?: ReactNode;
  to?: string;
  actions?: ReactNode;
}) {
  const body = (
    <>
      <div className="ah-item__top">
        <span className="ah-item__cat">{icon}<span>{category}</span></span>
        {status}
      </div>
      <p className="ah-item__title">{title}</p>
      {value != null && value !== "" && <div className="ah-item__value">{value}{valueNote && <small>{valueNote}</small>}</div>}
      {progress}
      {actions}
      {(footLeft || footRight) && (
        <div className="ah-item__foot"><span>{footLeft}</span><span>{footRight}</span></div>
      )}
    </>
  );
  return to ? <Link to={to} className="ah-item">{body}</Link> : <article className="ah-item">{body}</article>;
}
