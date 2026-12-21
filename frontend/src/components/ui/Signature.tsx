import type { ReactNode } from "react";
import { cx } from "./cx";
import "./signature.css";

/** Betting · Tablero: una cifra en fichas de tablero de paletas, una por carácter. `highlight` la enmarca (con valor). */
export function Flaps({ value, label, highlight }: { value: string; label?: string; highlight?: boolean }) {
  return (
    <span className={cx("ah-flaps", highlight && "is-hl")} role="img" aria-label={label ? `${label}: ${value}` : value}>
      {label && <em aria-hidden>{label}</em>}
      <span className="ah-flaps__digits" aria-hidden>
        {[...value].map((c, i) => <i key={i} className={c === "," || c === "." ? "is-sep" : undefined}>{c}</i>)}
      </span>
    </span>
  );
}

export type PlateTone = "neg" | "primary" | "accent" | "pos";

/** Gym · Discos: cifras como discos de pesas, con el código de colores reglamentario (rojo 25, azul 20, amarillo 15,
 * verde 10). El texto dice qué es cada uno: el color solo lo refuerza. */
export function Plates({ items }: { items: { value: string; label: string; note?: string; tone: PlateTone }[] }) {
  return (
    <div className="ah-plates">
      {items.map((p) => (
        <figure key={p.label} className={`ah-plate ah-plate--${p.tone}`}>
          <span className="ah-plate__disc" aria-hidden><b>{p.value}</b><span>{p.label}</span></span>
          <figcaption className="sr-only">{p.label}: {p.value}{p.note ? ` (${p.note})` : ""}</figcaption>
          {p.note && <span className="ah-plate__note" aria-hidden>{p.note}</span>}
        </figure>
      ))}
    </div>
  );
}

/** Car · Taller: kilómetros en los rodillos de un cuentakilómetros (el último, en naranja). */
export function Odometer({ km, digits = 6 }: { km: number; digits?: number }) {
  const text = String(Math.max(0, Math.round(km))).padStart(digits, "0");
  return (
    <span className="ah-odo" role="img" aria-label={`${km.toLocaleString("es-ES")} km`}>
      {[...text].map((c, i) => <i key={i} className={i === text.length - 1 ? "is-last" : undefined} aria-hidden>{c}</i>)}
      <span aria-hidden>km</span>
    </span>
  );
}

/** Tiro · Sello: el veredicto estampado, torcido como un sello de goma. */
export function Stamp({ tone, children, size = "md" }: { tone: "pos" | "neg" | "warn" | "neutral"; children: ReactNode; size?: "md" | "lg" }) {
  return <span className={cx("ah-stamp", `ah-stamp--${tone}`, size === "lg" && "ah-stamp--lg")}>{children}</span>;
}
