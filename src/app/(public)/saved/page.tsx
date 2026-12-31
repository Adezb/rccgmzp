import { Bookmark } from "lucide-react";
import type { Metadata } from "next";
import { PageHero } from "@/components/PageHero";
import { SavedLibraryClient } from "@/components/study/SavedLibraryClient";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "My Saved & Notes",
    description:
      "Access your privately saved hymns, bookmarked sermons and devotionals, and personal on-device study notes from RCCG Mount Zion Parish.",
    path: "/saved",
  }),
  robots: {
    index: false,
    follow: true,
  },
};

export default function SavedPage() {
  return (
    <div>
      <PageHero
        badge="Private On-Device Library"
        badgeIcon={<Bookmark className="size-3.5" />}
        title="My Saved & Notes"
        subtitle="Return quickly to bookmarked hymns, Sunday sermons, daily devotionals, and personal reflections saved strictly on this device."
        imageSrc="/images/sermon-image.webp"
        imageAlt="Open Bible and personal study notebook"
        hideImageOnMobile
      />

      <SavedLibraryClient />
    </div>
  );
}
