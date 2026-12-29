"use client";

import Image from "next/image";
import { OfflineEmblemCard } from "@/components/pwa/OfflineEmblemCard";
import {
  isDefaultSermonCover,
  toCssBackgroundImageUrl,
} from "@/lib/media/storage";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

interface OfflineAwareSermonCoverProps {
  src: string;
  alt: string;
  unoptimized?: boolean;
  label?: string;
  priority?: boolean;
  sizes?: string;
}

export function OfflineAwareSermonCover({
  src,
  alt,
  unoptimized = false,
  label = "Word of Life · Sermons & Devotionals",
  priority = false,
  sizes = "(max-width: 767px) 100vw, 42vw",
}: OfflineAwareSermonCoverProps) {
  const isOnline = useOnlineStatus();

  if (!isOnline) {
    return (
      <OfflineEmblemCard
        testId="sermon-preview-offline-card"
        label={label}
        className="h-full w-full"
      />
    );
  }

  if (isDefaultSermonCover(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        fetchPriority={priority ? "high" : undefined}
        loading={priority ? undefined : "lazy"}
        unoptimized={unoptimized}
        className="object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.03]"
      />
    );
  }

  return (
    <div
      data-testid="sermon-cover-frame"
      className="absolute inset-0 overflow-hidden bg-[#0b1d3a]"
    >
      <div
        aria-hidden="true"
        data-testid="sermon-cover-backdrop"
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
