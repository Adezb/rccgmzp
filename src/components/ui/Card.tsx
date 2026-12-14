import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tinted?: boolean;
  dark?: boolean;
  padded?: boolean;
  preserve3d?: boolean;
  children: ReactNode;
}

export function Card({
  tinted = false,
  dark = false,
  padded = true,
  preserve3d = false,
  className = "",
  children,
  ...props
}: CardProps) {
  const surfaceClasses = dark
    ? "border-[#9a7209]/35 bg-[#0b1d3a] text-white"
    : tinted
      ? "border-[#0b1d3a]/15 bg-[#f2eee6]/70"
      : "border-[#0b1d3a]/15 bg-white";
  const depthClass = preserve3d ? "transform-3d" : "[container-type:inline-size]";

  return (
    <div
      className={`mzp-card ${depthClass} rounded-2xl border ${surfaceClasses} ${
        padded ? "p-6" : ""
      } shadow-xs ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
