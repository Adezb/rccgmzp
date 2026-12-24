import {
  CalendarClock,
  HeartHandshake,
  Mail,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { FirstTimerForm } from "@/components/pastoral/FirstTimerForm";
import { Card } from "@/components/ui/Card";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "First-Timer & New Convert Welcome Card",
  description:
    "Connect with RCCG Mount Zion Parish in Ifako, Gbagada, Lagos as a First-Time Worshipper or New Convert. Jesus is Lord!",
  path: "/welcome",
});

export default function WelcomePage() {
  return (
    <div>
      <PageHero
        badge={<>Jesus Is Lord &bull; RCCG Mount Zion Parish</>}
        badgeIcon={<HeartHandshake className="size-3.5" />}
        title="You Are Welcome in Jesus Name"
        subtitle="We are truly honoured to worship with you today. Share a few quick details below so our pastors and follow-up family can pray with you and help you feel at home."
        imageSrc="/images/hero-sanctuary.jpeg"
        imageAlt="Sanctuary interior of RCCG Mount Zion Parish, Ifako, Gbagada"
        hideImageOnMobile
      />

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-5">
            <Card className="space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-[#705103] uppercase">
                <ShieldCheck
                  className="size-4 text-[#9a7209]"
                  aria-hidden="true"
                />
                <span>Warm Parish Care</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                Welcome to Mount Zion Family
              </h2>
              <p className="text-sm leading-relaxed text-[#475569]">
                Whether this is your first Sunday with us or you just made the
                eternal decision to follow Jesus Christ, we celebrate you! Fill
                the 3 quick required fields in under 30 seconds, or share extra
                details if you would like a pastoral visit or prayer call.
              </p>

              <ul className="space-y-3 border-t border-[#0b1d3a]/10 pt-4 text-sm text-[#16325c]">
                <li className="flex items-start gap-2.5">
                  <CalendarClock
                    className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">
                      Service Times:
                    </span>{" "}
                    Sundays 7:30 AM &amp; 9:45 AM (Sunday School 9:00 AM);
                    Tuesdays &amp; Thursdays 6:30 PM.
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <MapPin
                    className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                    aria-hidden="true"
                  />
                  <span>
                    45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Mail
                    className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                    aria-hidden="true"
                  />
                  <span>
                    Parish Office:{" "}
                    <a
                      href="mailto:info@rccgmzp.com"
                      className="font-semibold text-[#0b1d3a] underline underline-offset-4"
                    >
                      info@rccgmzp.com
                    </a>
                  </span>
                </li>
              </ul>

              <div className="border-t border-[#0b1d3a]/10 pt-4 text-sm">
                <Link
                  href="/prayer-request"
                  className="font-semibold text-[#16325c] underline underline-offset-4 hover:text-[#0b1d3a]"
                >
                  Need urgent prayer? Submit a confidential prayer request
                </Link>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-7">
            <Card tinted className="space-y-5">
              <div className="space-y-1.5 border-b border-[#0b1d3a]/12 pb-4">
                <h2 className="font-display text-2xl font-bold text-[#0b1d3a] sm:text-3xl">
                  Digital Welcome Card
                </h2>
                <p className="text-sm text-[#475569]">
                  First-Time Worshipper &amp; New Convert Card (RCCG Mount Zion
                  Parish)
                </p>
              </div>
              <FirstTimerForm />
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
