import { HeartHandshake, Lock, Mail, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { PrayerRequestForm } from "@/components/pastoral/PrayerRequestForm";
import { Card } from "@/components/ui/Card";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Prayer Request",
  description:
    "Submit a confidential prayer request to the Parish Pastorate and Prayer Warriors leadership at RCCG Mount Zion Parish, Gbagada, Lagos.",
  path: "/prayer-request",
});

export default function PrayerRequestPage() {
  return (
    <div>
      <PageHero
        badge={<>Confidential Pastoral Care &bull; NDPR Protected</>}
        badgeIcon={<Lock className="size-3.5" />}
        title="Submit a Confidential Prayer Request"
        subtitle={
          <>
            &ldquo;Do not be anxious about anything, but in every situation, by
            prayer and petition, with thanksgiving, present your requests to
            God.&rdquo; &mdash; Philippians 4:6&ndash;7
          </>
        }
        imageSrc="/images/hero-prayer.webp"
        imageAlt="Intercessory prayer and quiet devotion at RCCG Mount Zion Parish"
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
                <span>Strict Confidentiality</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                We Stand in Faith With You
              </h2>
              <p className="text-sm leading-relaxed text-[#475569]">
                Your prayer request goes directly to our Pastorate and
                intercessory prayer leadership. It is never published on this
                website or shared publicly.
              </p>
              <ul className="space-y-2.5 border-t border-[#0b1d3a]/10 pt-4 text-sm text-[#16325c]">
                <li className="flex items-start gap-2.5">
                  <Lock
                    className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                    aria-hidden="true"
                  />
                  <span>
                    Optional full anonymity discards your name, email, and phone
                    immediately on submission.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Mail
                    className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                    aria-hidden="true"
                  />
                  <span>
                    Direct Prayer Desk:{" "}
                    <a
                      href="mailto:prayer@rccgmzp.com"
                      className="font-semibold text-[#0b1d3a] underline underline-offset-4"
                    >
                      prayer@rccgmzp.com
                    </a>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <HeartHandshake
                    className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                    aria-hidden="true"
                  />
                  <span>
                    Have God&apos;s answer to share?{" "}
                    <Link
                      href="/testimonies#share-testimony"
                      className="font-semibold text-[#0b1d3a] underline underline-offset-4"
                    >
                      Share a testimony here
                    </Link>
                    .
                  </span>
                </li>
              </ul>
            </Card>
          </div>

          <div className="lg:col-span-7">
            <Card tinted className="space-y-5">
              <div className="space-y-1.5 border-b border-[#0b1d3a]/12 pb-4">
                <h2 className="font-display text-2xl font-bold text-[#0b1d3a] sm:text-3xl">
                  Prayer Request Form
                </h2>
                <p className="text-sm text-[#475569]">
                  Share as much or as little detail as you feel comfortable
                  sharing.
                </p>
              </div>
              <PrayerRequestForm />
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
