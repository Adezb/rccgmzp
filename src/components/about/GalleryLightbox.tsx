"use client";

import { ChevronLeft, ChevronRight, ImageIcon, WifiOff } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { Reveal3D } from "@/components/motion/Reveal3D";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import type { GalleryItem } from "@/types/database";

interface GalleryLightboxProps {
  items: GalleryItem[];
}

export function GalleryLightbox({ items }: GalleryLightboxProps) {
  const isOnline = useOnlineStatus();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const activeItem =
    selectedIndex !== null ? items[selectedIndex] ?? null : null;

  const showPrev = useCallback(() => {
    setSelectedIndex((prev) => {
      if (prev === null || items.length === 0) return prev;
      return prev === 0 ? items.length - 1 : prev - 1;
    });
  }, [items.length]);

  const showNext = useCallback(() => {
    setSelectedIndex((prev) => {
      if (prev === null || items.length === 0) return prev;
      return prev === items.length - 1 ? 0 : prev + 1;
    });
  }, [items.length]);

  useEffect(() => {
    if (selectedIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        showPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        showNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedIndex, showPrev, showNext]);

  if (!isOnline) {
    return (
      <Card
        tinted
        data-testid="gallery-offline-card"
        className="flex flex-col items-center gap-3 border-[#c59b27]/40 py-12 text-center"
      >
        <div className="inline-flex size-12 items-center justify-center rounded-full bg-[#0b1d3a] text-[#f3e4b2]">
          <WifiOff aria-hidden="true" className="size-6" />
        </div>
        <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
          Parish Photo Gallery
        </h3>
        <p className="max-w-[56ch] text-sm leading-relaxed text-[#475569]">
          Connect to the internet to explore moments of worship, fellowship, and
          sanctuary milestones. Photos are paused in offline mode to keep the
          app fast and save your data.
        </p>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card tinted className="flex flex-col items-center gap-3 py-12 text-center">
        <div className="inline-flex size-12 items-center justify-center rounded-full bg-[#0b1d3a] text-[#f3e4b2]">
          <ImageIcon aria-hidden="true" className="size-6" />
        </div>
        <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
          Parish Photo Gallery Coming Soon
        </h3>
        <p className="max-w-[54ch] text-sm text-[#475569]">
          Photographs from Sunday worship, special programmes, and the Zion
          Basilica project will be showcased here once published by our media
          team.
        </p>
      </Card>
    );
  }

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, index) => (
          <Reveal3D
            key={item.id}
            className="h-full"
            delay={(index % 3) * 0.07}
          >
            <TiltCard3D className="h-full" maxTilt={4} liftY={-5}>
              <button
                type="button"
                onClick={() => setSelectedIndex(index)}
                aria-label={`View photo: ${item.title}`}
                className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#0b1d3a]/15 bg-white text-start shadow-xs transition-[border-color,box-shadow] duration-300 hover:border-[#9a7209]/60 hover:shadow-md"
              >
                <div className="w-full overflow-hidden bg-[#0b1d3a]/5">
                  <Image
                    src={item.image_url}
                    alt={item.title}
                    width={800}
                    height={600}
                    loading="lazy"
                    unoptimized
                    className="aspect-[4/3] w-full object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.04]"
                  />
                </div>
                <div className="space-y-1.5 p-4">
                  <Badge tone="gold">{item.category}</Badge>
                  <p className="font-display text-xl font-bold text-[#0b1d3a]">
                    {item.title}
                  </p>
                  {item.caption ? (
                    <p className="line-clamp-2 text-xs text-[#475569]">
                      {item.caption}
                    </p>
                  ) : null}
                </div>
              </button>
            </TiltCard3D>
          </Reveal3D>
        ))}
      </div>

      <ModalDialog
        open={activeItem !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedIndex(null);
        }}
        title={activeItem?.title ?? "Gallery photo"}
        maxWidthClass="max-w-4xl"
      >
        {activeItem && selectedIndex !== null ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl bg-[#0b1d3a]">
              <Image
                src={activeItem.image_url}
                alt={activeItem.title}
                width={1400}
                height={900}
                unoptimized
                className="aspect-[16/10] w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge tone="gold">{activeItem.category}</Badge>
                  <span className="text-xs font-semibold text-[#475569]">
                    Photo {selectedIndex + 1} of {items.length}
                  </span>
                </div>
                {activeItem.caption ? (
                  <p className="text-sm text-[#475569]">{activeItem.caption}</p>
                ) : null}
              </div>

              {items.length > 1 ? (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    onClick={showPrev}
                    aria-label="Previous photo"
                  >
                    <ChevronLeft aria-hidden="true" className="size-4" />
                    <span>Previous</span>
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={showNext}
                    aria-label="Next photo"
                  >
                    <span>Next</span>
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </>
  );
}
