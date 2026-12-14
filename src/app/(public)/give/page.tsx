import { Heart, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { PageHero } from "@/components/PageHero";
import { BankAccountCard } from "@/components/give/BankAccountCard";
import { Reveal3D } from "@/components/motion/Reveal3D";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Online Giving",
  description:
    "Give offerings, tithes, thanksgiving, or support the Zion Basilica Project at RCCG Mount Zion Parish, Ifako, Gbagada, Lagos.",
  path: "/give",
});

export default function GivePage() {
  return (
    <div>
      <PageHero
        badge={<>Stewardship &amp; Partnership</>}
        badgeIcon={<Heart className="size-3.5" />}
        title="Online Giving & Partnership"
        imageSrc="/images/hero-give.webp"
        imageAlt="Cheerful giving and partnership supporting RCCG Mount Zion Parish"
        hideImageOnMobile
      >
        <blockquote className="max-w-2xl border-s-4 border-[#c59b27] ps-4 text-base leading-relaxed text-[#f3e4b2]">
          “Every man according as he purposeth in his heart, so let him give;
          not grudgingly, or of necessity: for God loveth a cheerful giver.”
          <footer className="mt-1 text-xs font-bold tracking-[0.14em] text-white/90 uppercase">
            — 2 Corinthians 9:7
          </footer>
        </blockquote>
      </PageHero>

      <section
        aria-label="Official Parish Bank Accounts"
        className="mx-auto max-w-7xl space-y-10 overflow-x-clip px-4 py-14 sm:px-6 sm:py-18"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Reveal3D className="h-full" delay={0}>
            <TiltCard3D
              className="h-full"
              maxTilt={2.5}
              liftY={-4}
              glare
              tapFeedback={false}
            >
              <BankAccountCard
                badgeText="General Worship Giving"
                purpose="Offering, Tithe & Thanksgiving"
                bankName="Ecobank"
                accountName="RCCG MOUNT ZION PARISH"
                accountNumber="4432026642"
                narrationHint="Example: Tithe / Offering / First Fruit / Thanksgiving"
                logoSrc="/images/bank-ecobank.webp"
                logoAlt="Ecobank logo"
                logoWidth={1530}
                logoHeight={452}
              />
            </TiltCard3D>
          </Reveal3D>

          <Reveal3D className="h-full" delay={0.1}>
            <TiltCard3D
              className="h-full"
              maxTilt={2.5}
              liftY={-4}
              glare
              tapFeedback={false}
            >
              <BankAccountCard
                featured
                badgeText="Sanctuary Building Fund"
                purpose="Support Zion Basilica Project"
                bankName="Jubilee-Life Mortgage Bank Plc"
                accountName="RCCG MOUNT ZION PARISH"
                accountNumber="0001279272"
                narrationHint="Example: Zion Basilica Building Project"
                logoSrc="/images/bank-jubilee-life.webp"
                logoAlt="Jubilee-Life Mortgage Bank Plc logo"
                logoWidth={1530}
                logoHeight={452}
              />
            </TiltCard3D>
          </Reveal3D>
        </div>

        <Card tinted className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0b1d3a]">
              <ShieldCheck
                aria-hidden="true"
                className="size-5 text-[#9a7209]"
              />
              <h2>Transfer Verification &amp; Partnership Inquiries</h2>
            </div>
            <p className="max-w-[62ch] text-sm leading-relaxed text-[#475569]">
              Please verify that the recipient account name reads{" "}
              <strong className="text-[#0b1d3a]">RCCG MOUNT ZION PARISH</strong>{" "}
              before confirming your bank transfer. For project pledges,
              receipts, or special seed inquiries, email{" "}
              <a
                href="mailto:info@rccgmzp.com"
                className="font-semibold text-[#16325c] underline underline-offset-4"
              >
                info@rccgmzp.com
              </a>
              .
            </p>
          </div>

          <div className="shrink-0">
            <ButtonLink href="/contact" variant="secondary">
              Contact Parish Finance Office
            </ButtonLink>
          </div>
        </Card>
      </section>
    </div>
  );
}
