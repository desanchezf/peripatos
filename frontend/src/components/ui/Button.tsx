import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export type ButtonVariant = "primary" | "accent" | "soft" | "ghost";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Una sola `primary` por vista; `accent` para la acción secundaria destacada; `ghost` para cancelar/volver. */
  variant?: ButtonVariant;
  icon?: ReactNode;
}

export function Button({ variant = "primary", icon, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={cx("ah-btn", `ah-btn--${variant}`, className)} {...rest}>
      {icon}
      {children}
    </button>
  );
}
