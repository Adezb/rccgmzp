import { BookOpen, Heart, WifiOff } from "lucide-react";
import type { Metadata } from "next";
import { OfflineRetryButton } from "@/components/pwa/OfflineRetryButton";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Offline Mode",
  description:
    "You appear to be offline. Access your cached RCCG Mount Zion Parish Hymnal and parish giving details anytime.",
  path: "/offline",
});

export default function OfflinePage() {
  return (
    <section
      aria-labelledby="offline-heading"
      className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24"
    >
      <Card className="space-y-6 border-[#c59b27]/40 p-6 text-center sm:p-10">
        <div className="flex justify-center">
          <Badge tone="gold" icon={<WifiOff className="size-3.5" />}>
            No Internet Connection
          </Badge>
        </div>

        <h1
          id="offline-heading"
          className="font-display text-3xl font-bold text-[#0b1d3a] sm:text-4xl"
        >
          You Are Currently Offline
        </h1>

        <p className="mx-auto max-w-[52ch] text-base leading-relaxed text-[#475569]">
          This page requires a brief internet connection, but your saved{" "}
          <strong className="text-[#0b1d3a]">
            English &amp; Yoruba RCCG Hymnal
          </strong>{" "}
          and parish giving accounts stay available offline on your device.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <ButtonLink href="/hymns" variant="primary" size="lg">
            <BookOpen aria-hidden="true" className="size-4" />
            <span>Open Offline Hymnal</span>
          </ButtonLink>

          <ButtonLink href="/give" variant="gold" size="lg">
            <Heart aria-hidden="true" className="size-4" />
            <span>Parish Giving Details</span>
          </ButtonLink>

          <OfflineRetryButton />
        </div>
      </Card>
    </section>
  );
}
