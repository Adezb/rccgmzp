"use client";

import { Clock, MapPin, Navigation, WifiOff } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

interface OfflineAwareMapFrameProps {
  embedSrc: string;
}

export function OfflineAwareMapFrame({ embedSrc }: OfflineAwareMapFrameProps) {
  const isOnline = useOnlineStatus();

  if (!isOnline) {
    return (
      <div
        data-testid="map-offline-card"
        className="flex aspect-[16/10] h-full min-h-[300px] w-full flex-col justify-between bg-[radial-gradient(ellipse_at_top,#122b54_0%,#0b1d3a_55%,#081428_100%)] p-6 text-white sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge
            tone="gold"
            icon={<WifiOff className="size-3.5" />}
            className="border-[#c59b27]/60 bg-[#16325c] text-[#f3e4b2]"
          >
            Interactive Map Offline
          </Badge>
          <span className="text-xs font-semibold tracking-wider text-[#f3e4b2]/90 uppercase">
            Area 15 · Zone 3 · LP 44
          </span>
        </div>

        <div className="space-y-3 py-4">
          <div className="flex items-start gap-3">
            <MapPin
              aria-hidden="true"
              className="mt-1 size-5 shrink-0 text-[#c59b27]"
            />
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                Sanctuary Directions Card
              </h3>
              <p className="mt-1 text-sm font-medium text-[#f3e4b2]">
                45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria
              </p>
            </div>
          </div>

          <p className="flex items-start gap-3 text-xs leading-relaxed text-white/85 sm:text-sm">
            <Navigation
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[#c59b27]"
            />
            <span>
              <strong>Landmark:</strong> Off Gbagada Expressway, near Ifako /
              Charley Boy Bus Stop, Ifako-Gbagada.
            </span>
          </p>

          <p className="flex items-start gap-3 text-xs leading-relaxed text-white/85 sm:text-sm">
            <Clock
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[#c59b27]"
            />
            <span>
              <strong>Service Times:</strong> Regular Sundays 7:30 AM &amp; 9:45
              AM (Sunday School 9:00 AM) · Tue &amp; Thu 6:30 PM.
            </span>
          </p>
        </div>

        <p className="border-t border-white/15 pt-3 text-xs font-medium text-[#f3e4b2]">
          Map loads automatically when back online.
        </p>
      </div>
    );
  }

  return (
    <iframe
      src={embedSrc}
      title="Map showing RCCG Mount Zion Parish, 45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria"
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      className="aspect-[16/10] h-full min-h-[300px] w-full border-0"
    />
  );
}
