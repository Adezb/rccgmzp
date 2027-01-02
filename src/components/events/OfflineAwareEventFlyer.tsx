"use client";

import Image from "next/image";
import { OfflineEmblemCard } from "@/components/pwa/OfflineEmblemCard";
import { toCssBackgroundImageUrl } from "@/lib/media/storage";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

interface OfflineAwareEventFlyerProps {
  src: string;
  alt: string;
  unoptimized?: boolean;
  label?: string;
  priority?: boolean;
  sizes?: string;
}

export function OfflineAwareEventFlyer({
  src,
  alt,
  unoptimized = true,
  label = "RCCG Mount Zion Parish · Parish Event",
  priority = false,
  sizes = "(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw",
}: OfflineAwareEventFlyerProps) {
  const isOnline = useOnlineStatus();

  if (!isOnline) {
    return (
      <OfflineEmblemCard
        testId="event-flyer-offline-card"
        label={label}
        className="h-full w-full"
      />
    );
  }

  return (
    <div
      data-testid="event-flyer-frame"
      className="absolute inset-0 overflow-hidden bg-[#0b1d3a]"
    >
      <div
        aria-hidden="true"
        data-testid="event-flyer-backdrop"
        className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center blur-xl brightness-75 opacity-65"
        style={{ backgroundImage: toCssBackgroundImageUrl(src) }}
      />
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        fetchPriority={priority ? "high" : undefined}
        loading={priority ? undefined : "lazy"}
        unoptimized={unoptimized}
        className="relative z-10 object-contain p-1.5 drop-shadow-[0_6px_18px_rgba(11,29,58,0.35)] transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.03]"
      />
    </div>
  );
}
