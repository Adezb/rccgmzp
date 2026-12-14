import Image from "next/image";
import type { ReactNode } from "react";
import { Reveal3D } from "@/components/motion/Reveal3D";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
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

          <div
            className={
              hideImageOnMobile
                ? "relative z-10 hidden lg:col-span-5 lg:block"
                : "relative z-10 lg:col-span-5"
            }
          >
            <Reveal3D aboveFold y={10} rotateX={2.5} duration={0.42}>
              <TiltCard3D maxTilt={3} liftY={-4} tapFeedback={false}>
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/15 bg-white/5 shadow-2xl">
                  <Image
                    src={imageSrc}
                    alt={imageAlt}
                    fill
                    priority={!hideImageOnMobile}
                    fetchPriority={hideImageOnMobile ? undefined : "high"}
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                  />
                </div>
              </TiltCard3D>
            </Reveal3D>
          </div>
        </div>
      </div>
    </section>
  );
}
