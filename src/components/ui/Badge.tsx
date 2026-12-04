import type { ReactNode } from "react";

type BadgeTone = "navy" | "gold" | "crimson" | "neutral";

const TONE_CLASSES: Record<BadgeTone, string> = {
  navy: "bg-[#0b1d3a] text-white border-[#0b1d3a]",
  gold: "bg-[#f3e4b2]/60 text-[#5c4302] border-[#9a7209]/40",
  crimson: "bg-[#8b1e2d]/10 text-[#721623] border-[#8b1e2d]/30",
  neutral: "bg-[#f2eee6] text-[#16325c] border-[#0b1d3a]/20",
};

interface BadgeProps {
  tone?: BadgeTone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Badge({
  tone = "neutral",
  icon,
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      <span>{children}</span>
    </span>
  );
}
