import type { HTMLAttributes } from "react";
import { cx } from "./cx";

export type BadgeTone = "pos" | "neg" | "warn" | "primary" | "accent" | "neutral";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone: BadgeTone;
}

/** Los tonos de estado (pos/neg/warn) deben llevar su glifo (✓ ✕ ●) en `children`: nunca solo color. */
export function Badge({ tone, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cx("ah-badge", `ah-badge--${tone}`, className)} {...rest}>
      {children}
    </span>
  );
}
