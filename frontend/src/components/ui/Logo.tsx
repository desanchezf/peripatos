import { APP_TITLE } from "../../app.config";
import { cx } from "./cx";

export interface LogoProps {
  /** `full`: símbolo + nombre de la app; `mark`: solo el símbolo (cabeceras, espacios pequeños). */
  variant?: "full" | "mark";
  /** Alto en px del símbolo. */
  height?: number;
  className?: string;
}

/** Marca de la app: su favicon (design-system/favicons/<app>, copiado a public/ por sync.py) y su nombre. */
export function Logo({ variant = "full", height = 32, className }: LogoProps) {
  const mark = <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt={variant === "mark" ? APP_TITLE : ""} height={height} width={height} />;
  if (variant === "mark") return <span className={cx("ah-logo", className)}>{mark}</span>;
  return (
    <span className={cx("ah-logo", className)}>
      {mark}
      <span className="ah-logo__name">{APP_TITLE}</span>
    </span>
  );
}
