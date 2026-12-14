"use client";

import * as m from "motion/react-m";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { buttonClasses } from "@/components/ui/Button";

type ButtonVariant = "primary" | "secondary" | "gold" | "ghost" | "danger";
type ButtonSize = "md" | "lg";

export interface TapSubmitButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
  > {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

export function TapSubmitButton({
  variant = "primary",
  size = "md",
  type = "submit",
  disabled,
  className = "",
  children,
  ...props
}: TapSubmitButtonProps) {
  return (
    <m.button
      type={type}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.985 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={buttonClasses(variant, size, className)}
      {...props}
    >
      {children}
    </m.button>
  );
}
