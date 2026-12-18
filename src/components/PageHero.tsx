import type { ReactNode } from "react";
import { PageHeroMedia } from "@/components/PageHeroMedia";
import { Badge } from "@/components/ui/Badge";

export interface PageHeroProps {
  badge?: ReactNode;
  badgeIcon?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  imageSrc: string;
  imageAlt: string;
  hideImageOnMobile?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}

export function PageHero({
  badge,
  badgeIcon,
  title,
  subtitle,
  imageSrc,
  imageAlt,
  hideImageOnMobile = false,
  actions,
  children,
}: PageHeroProps) {
  return (
    <section className="relative z-20 border-b border-[#c59b27]/30 bg-[#0b1d3a] py-12 text-white sm:py-16 lg:py-20">
      {/* Keep ambient gradient clipping isolated so anchored popovers inside actions never clip */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_top_right,rgba(197,155,39,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(22,50,92,0.75),transparent_70%)]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="relative z-30 space-y-4 sm:space-y-5 lg:col-span-7">
            {badge ? (
              <Badge
                tone="gold"
                icon={badgeIcon}
                className="border-[#f3e4b2]/45 bg-[#16325c] text-[#f3e4b2]"
              >
                {badge}
              </Badge>
            ) : null}

            <h1
              style={{ fontSize: "var(--text-h1)" }}
              className="font-display font-bold tracking-tight text-white"
            >
              {title}
            </h1>

            {subtitle ? (
              <p className="prose-devotional text-base leading-relaxed text-white/90 sm:text-lg">
                {subtitle}
              </p>
            ) : null}

            {children}

            {actions ? (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {actions}
              </div>
            ) : null}
          </div>

          <PageHeroMedia
            imageSrc={imageSrc}
            imageAlt={imageAlt}
            hideImageOnMobile={hideImageOnMobile}
          />
        </div>
      </div>
    </section>
  );
}
