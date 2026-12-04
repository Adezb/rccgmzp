import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tinted?: boolean;
  children: ReactNode;
}

export function Card({
  tinted = false,
  className = "",
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`mzp-card [container-type:inline-size] rounded-2xl border border-[#0b1d3a]/15 ${
        tinted ? "bg-[#f2eee6]/70" : "bg-white"
      } p-6 shadow-xs ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
