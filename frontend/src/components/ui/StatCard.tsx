import type { HTMLAttributes, ReactNode } from "react";
import "./dashboard.css";
import { cx } from "./cx";

export type DeltaDirection = "pos" | "neg" | "neutral";

export interface StatCardDelta {
  direction: DeltaDirection;
  /** Ya formateado por el consumidor, con signo o glifo (▲ ▼ ●): nunca solo color. */
  text: string;
}

export interface StatCardProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
  /** Ya formateado por el consumidor (tabular-nums lo aplica el componente). */
  value: string;
  delta?: StatCardDelta;
  /** Icono opcional (lucide) dentro de una caja de color suave. */
  icon?: ReactNode;
}

/** Cifra con su etiqueta, mismo aspecto que KpiCard: icono y etiqueta arriba, cifra grande y la variación debajo. */
export function StatCard({ label, value, delta, icon, className, ...rest }: StatCardProps) {
  return (
    <section className={cx("ah-kpi", className)} aria-label={label} {...rest}>
      <div className="ah-kpi__head">
        <span className="ah-kpi__label">{icon && <span className="ah-kpi__icon">{icon}</span>}<span className="truncate">{label}</span></span>
      </div>
      <p className={cx("ah-kpi__value", value.length > 10 && "is-long")} title={value}>{value}</p>
      {delta && (
        <p className="ah-kpi__sub">
          <span className={cx(delta.direction === "pos" && "is-pos", delta.direction === "neg" && "is-neg")}>{delta.text}</span>
        </p>
      )}
    </section>
  );
}
