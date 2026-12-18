"use client";

import { WifiOff } from "lucide-react";
import Image from "next/image";

interface OfflineEmblemCardProps {
  label?: string;
  className?: string;
  testId?: string;
}

export function OfflineEmblemCard({
  label = "RCCG Mount Zion Parish",
  className = "",
  testId,
}: OfflineEmblemCardProps) {
  return (
    <div
      data-testid={testId}
      className={`flex flex-col items-center justify-center gap-3 bg-[radial-gradient(ellipse_at_top,#122b54_0%,#0b1d3a_55%,#081428_100%)] px-6 py-8 text-center text-white ${className}`.trim()}
    >
      <div className="inline-flex size-16 items-center justify-center rounded-full border border-[#c59b27]/55 bg-[#16325c]/80 p-3 shadow-lg">
        <Image
          src="/images/mount-zion-mark.svg"
          alt=""
          aria-hidden="true"
          width={123}
          height={64}
          loading="eager"
          unoptimized
          className="h-9 w-auto"
        />
      </div>

      <p className="font-display text-xl font-bold text-[#f3e4b2]">{label}</p>

      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c59b27]/45 bg-[#16325c]/90 px-3 py-1 text-xs font-semibold text-[#f3e4b2]">
        <WifiOff aria-hidden="true" className="size-3.5 text-[#c59b27]" />
        <span>Offline view · Photos appear when you&apos;re back online</span>
      </span>
    </div>
  );
}
