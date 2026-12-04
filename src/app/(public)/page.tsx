import { HeroCarousel } from "@/components/home/HeroCarousel";
import { LatestSermonPreview } from "@/components/home/LatestSermonPreview";
import { LocationMapSection } from "@/components/home/LocationMapSection";
import { QuickActionGrid } from "@/components/home/QuickActionGrid";
import { ServiceScheduleSection } from "@/components/home/ServiceScheduleSection";

export const revalidate = 60;

const CHURCH_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Church",
  name: "RCCG Mount Zion Parish",
  url: "https://rccgmzp.com",
  email: "info@rccgmzp.com",
  address: {
    "@type": "PostalAddress",
    streetAddress: "45 Yetunde Brown Street, Ifako, Gbagada",
    addressLocality: "Lagos",
    addressCountry: "NG",
  },
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(CHURCH_JSON_LD) }}
      />
      <HeroCarousel />
      <QuickActionGrid />
      <ServiceScheduleSection />
      <LatestSermonPreview />
      <LocationMapSection />
    </>
  );
}
