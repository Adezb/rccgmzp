"use client";

import QRCode from "qrcode";
import { useMemo } from "react";
import { resolveQrOverlayTarget } from "@/lib/projection/channel";
import type { ProjectionMode, QrOverlayType, SlideType } from "@/types/database";

interface QrOverlayCardProps {
  qrOverlay: QrOverlayType;
  mode: ProjectionMode;
  activeHymnNumber: number | null;
  slideType?: SlideType;
  siteUrl?: string;
  preview?: boolean;
}

function buildQrSvgPath(url: string): { size: number; path: string } {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const commands: string[] = [];

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (data[row * size + col]) {
        commands.push(`M${col},${row}h1v1h-1z`);
      }
    }
  }

  return { size, path: commands.join("") };
}

export function QrOverlayCard({
  qrOverlay,
  mode,
  activeHymnNumber,
  slideType,
  siteUrl,
  preview = false,
}: QrOverlayCardProps) {
  const target = resolveQrOverlayTarget({
    qrOverlay,
    mode,
    activeHymnNumber,
    slideType,
    siteUrl,
  });

  const qrVector = useMemo(() => {
    if (!target) return null;
    return buildQrSvgPath(target.url);
  }, [target]);

  if (!target || !qrVector) {
    return null;
  }

  const positionClass =
    mode === "lower_third"
      ? "bottom-[31.5cqh] right-[4cqw]"
      : "bottom-[5cqh] right-[5cqw]";

  return (
    <aside
      aria-label={target.caption}
      data-testid="projection-qr-overlay"
      data-qr-url={target.url}
      className={`pointer-events-none absolute z-30 flex flex-col items-center rounded-[1.2cqw] border-[0.22cqw] border-[#c59b27] bg-white shadow-2xl ${positionClass} ${
        preview ? "p-[0.8cqw]" : "p-[1cqw]"
      }`}
    >
      <svg
        role="img"
        aria-label={`QR code: ${target.caption}`}
        viewBox={`-2 -2 ${qrVector.size + 4} ${qrVector.size + 4}`}
        shapeRendering="crispEdges"
        className="size-[9.5cqw] min-w-10 bg-white"
      >
        <path d={qrVector.path} fill="#0b1d3a" />
      </svg>
      <p className="mt-[0.55cqw] max-w-[12cqw] text-center text-[1.05cqw] leading-tight font-extrabold tracking-tight text-[#0b1d3a]">
        {target.caption}
      </p>
    </aside>
  );
}
