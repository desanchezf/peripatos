import type React from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import "./forms.css";

/** Campo de formulario con la etiqueta en una línea (sin la unidad) y la unidad dentro del campo, a la derecha.
 * Así las etiquetas largas no empujan su campo hacia abajo y todos quedan alineados en la rejilla. */
export function Field({ id, label, unit, hint, error, className, ...input }: {
  id: string;
  label: string;
  unit?: string;
  hint?: ReactNode;
  error?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cx("ah-field", className)}>
      <label className="ah-field__label" htmlFor={id} title={label}>{label}</label>
      <div className={cx("ah-field__control", error && "is-invalid")}>
        <input id={id} aria-invalid={error ? true : undefined} {...input} />
        {unit && <span className="ah-field__unit" aria-hidden>{unit}</span>}
      </div>
      {error ? <p className="ah-field__error">{error}</p> : hint && <p className="ah-field__hint">{hint}</p>}
    </div>
  );
}

/** Misma etiqueta y error que Field para un control propio (fecha, hora, desplegable…), que ocupa todo el ancho
 * de su columna como los demás. */
export function FieldShell({ id, label, error, children, className }: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("ah-field ah-field--shell", className)}>
      <label className="ah-field__label" htmlFor={id} title={label}>{label}</label>
      {children}
      {error && <p className="ah-field__error">{error}</p>}
    </div>
  );
}

/** Grupo de campos con título: una rejilla de columnas iguales. Con `columns`, ese número fijo (elegido para que la
 * última fila no quede con un campo suelto); en móvil, de dos en dos. */
export function FieldGroup({ title, columns, children, className }: { title: string; columns?: number; children: ReactNode; className?: string }) {
  return (
    <fieldset className={cx("ah-fieldgroup", className)}>
      <legend className="ah-fieldgroup__title">{title}</legend>
      <div className={cx("ah-fieldgroup__grid", columns ? "has-cols" : undefined)} style={columns ? ({ "--cols": columns } as React.CSSProperties) : undefined}>
        {children}
      </div>
    </fieldset>
  );
}
