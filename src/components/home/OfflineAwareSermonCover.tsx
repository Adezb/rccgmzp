"use client";

import Image from "next/image";
import { OfflineEmblemCard } from "@/components/pwa/OfflineEmblemCard";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

interface OfflineAwareSermonCoverProps {
  src: string;
  alt: string;
  unoptimized?: boolean;
  label?: string;
}

export function OfflineAwareSermonCover({
  src,
  alt,
  unoptimized = false,
  label = "Word of Life · Weekly Devotionals",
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

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes="(max-width: 767px) 100vw, 42vw"
      loading="lazy"
      unoptimized={unoptimized}
      className="object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.03]"
    />
  );
}
