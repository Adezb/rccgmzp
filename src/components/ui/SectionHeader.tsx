import type { ReactNode } from "react";

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  headingId?: string;
  as?: "h1" | "h2" | "h3";
  align?: "start" | "center";
  action?: ReactNode;
  dark?: boolean;
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  headingId,
  as = "h2",
  align = "start",
  action,
  dark = false,
}: SectionHeaderProps) {
  const HeadingTag = as;
  const headingStyle =
    as === "h1"
      ? { fontSize: "var(--text-h1)" }
      : as === "h2"
        ? { fontSize: "var(--text-h2)" }
        : { fontSize: "var(--text-h3)" };

  const centered = align === "center";

  return (
    <div
      className={`flex flex-col gap-4 ${
        centered
          ? "items-center text-center"
          : "sm:flex-row sm:items-end sm:justify-between"
      }`}
    >
      <div className={centered ? "max-w-2xl" : "max-w-2xl"}>
        {eyebrow ? (
          <p
            className={`text-xs font-bold tracking-[0.16em] uppercase ${
              dark ? "text-[#f3e4b2]" : "text-[#9a7209]"
            }`}
          >
            {eyebrow}
          </p>
        ) : null}
        <HeadingTag
          id={headingId}
          style={headingStyle}
          className={`mt-1.5 font-bold tracking-tight ${
            dark ? "text-white" : "text-[#0b1d3a]"
          }`}
        >
          {title}
        </HeadingTag>
        {subtitle ? (
          <p
            className={`mt-2.5 text-base leading-relaxed ${
              centered ? "mx-auto max-w-[58ch]" : "max-w-[60ch]"
            } ${dark ? "text-white/85" : "text-[#475569]"}`}
          >
            {subtitle}
          </p>
        ) : null}
      </div>

      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
