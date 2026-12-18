"use client";

import Image from "next/image";
import { Reveal3D } from "@/components/motion/Reveal3D";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
import { OfflineEmblemCard } from "@/components/pwa/OfflineEmblemCard";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

interface PageHeroMediaProps {
  imageSrc: string;
  imageAlt: string;
  hideImageOnMobile?: boolean;
}

export function PageHeroMedia({
  imageSrc,
  imageAlt,
  hideImageOnMobile = false,
}: PageHeroMediaProps) {
  const isOnline = useOnlineStatus();

  if (!isOnline) {
    return (
      <div className="relative z-10 hidden lg:col-span-5 lg:block">
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#c59b27]/35 shadow-2xl">
          <OfflineEmblemCard
            testId="page-hero-offline-card"
            className="h-full w-full"
          />
        </div>
      </div>
    );
  }

  return (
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
  );
}
