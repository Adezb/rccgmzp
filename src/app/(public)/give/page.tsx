import { Heart, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { BankAccountCard } from "@/components/give/BankAccountCard";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Online Giving",
  description:
    "Give offerings, tithes, thanksgiving, or support the Zion Basilica Project at RCCG Mount Zion Parish, Ifako, Gbagada, Lagos.",
};

export default function GivePage() {
  return (
    <div>
      <section className="border-b border-[#c59b27]/30 bg-[#0b1d3a] py-14 text-white sm:py-20">
        <div className="mx-auto max-w-7xl space-y-5 px-4 sm:px-6">
          <Badge
            tone="gold"
            icon={<Heart className="size-3.5" />}
            className="border-[#f3e4b2]/45 bg-[#16325c] text-[#f3e4b2]"
          >
            Stewardship &amp; Partnership
          </Badge>
          <h1
            style={{ fontSize: "var(--text-h1)" }}
            className="font-display font-bold tracking-tight text-white"
          >
            Online Giving &amp; Partnership
          </h1>
          <blockquote className="max-w-2xl border-s-4 border-[#c59b27] ps-4 text-base leading-relaxed text-[#f3e4b2]">
            “Every man according as he purposeth in his heart, so let him give;
            not grudgingly, or of necessity: for God loveth a cheerful giver.”
            <footer className="mt-1 text-xs font-bold tracking-[0.14em] text-white/90 uppercase">
              — 2 Corinthians 9:7
            </footer>
          </blockquote>
        </div>
      </section>

      <section
        aria-label="Official Parish Bank Accounts"
        className="mx-auto max-w-7xl space-y-10 px-4 py-14 sm:px-6 sm:py-18"
      >
        <div className="grid gap-6 md:grid-cols-2">
          <BankAccountCard
            badgeText="General Worship Giving"
            purpose="Offering, Tithe & Thanksgiving"
            bankName="Ecobank"
            accountName="RCCG MOUNT ZION PARISH"
            accountNumber="4432026642"
            narrationHint="Example: Tithe / Offering / First Fruit / Thanksgiving"
          />

          <BankAccountCard
            featured
            badgeText="Sanctuary Building Fund"
            purpose="Support Zion Basilica Project"
            bankName="Jubilee-Life Mortgage Bank Plc"
            accountName="RCCG MOUNT ZION PARISH"
            accountNumber="0001279272"
            narrationHint="Example: Zion Basilica Building Project"
          />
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
