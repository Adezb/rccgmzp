import { Clock, Lock, Mail, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/components/pastoral/ContactForm";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Reach the Parish Office at RCCG Mount Zion Parish (Area 15, Zone 3, LP 44), 45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria.",
};

export default function ContactPage() {
  return (
    <div>
      <section className="border-b border-[#c59b27]/30 bg-[#0b1d3a] py-14 text-white sm:py-20">
        <div className="mx-auto max-w-7xl space-y-4 px-4 sm:px-6">
          <Badge
            tone="gold"
            icon={<MapPin className="size-3.5" />}
            className="border-[#f3e4b2]/45 bg-[#16325c] text-[#f3e4b2]"
          >
            Area 15 &bull; Zone 3 &bull; Lagos Province 44
          </Badge>
          <h1
            style={{ fontSize: "var(--text-h1)" }}
            className="font-display font-bold tracking-tight text-white"
          >
            Contact RCCG Mount Zion Parish
          </h1>
          <p className="prose-devotional text-base leading-relaxed text-white/90 sm:text-lg">
            Plan your first visit, enquire about joining a ministry department,
            or reach our Parish Office directly in Gbagada, Lagos.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-5">
            <Card className="space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-bold tracking-[0.14em] text-[#705103] uppercase">
                  Parish Sanctuary
                </p>
                <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                  Location &amp; Official Desks
                </h2>
              </div>

              <div className="flex items-start gap-3 text-sm leading-relaxed text-[#16325c]">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-[#0b1d3a]">
                    RCCG Mount Zion Parish
                  </p>
                  <p>45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria</p>
                </div>
              </div>

              <div className="space-y-2.5 border-t border-[#0b1d3a]/10 pt-4 text-sm text-[#16325c]">
                <p className="font-semibold text-[#0b1d3a]">Official Email Desks</p>
                <ul className="space-y-2">
                  <li className="flex items-center gap-2.5">
                    <Mail
                      className="size-4 shrink-0 text-[#9a7209]"
                      aria-hidden="true"
                    />
                    <span>
                      General Enquiries:{" "}
                      <a
                        href="mailto:info@rccgmzp.com"
                        className="font-semibold text-[#0b1d3a] underline underline-offset-4"
                      >
                        info@rccgmzp.com
                      </a>
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Mail
                      className="size-4 shrink-0 text-[#9a7209]"
                      aria-hidden="true"
                    />
                    <span>
                      Prayer Desk:{" "}
                      <a
                        href="mailto:prayer@rccgmzp.com"
                        className="font-semibold text-[#0b1d3a] underline underline-offset-4"
                      >
                        prayer@rccgmzp.com
                      </a>
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Mail
                      className="size-4 shrink-0 text-[#9a7209]"
                      aria-hidden="true"
                    />
                    <span>
                      Parish Office:{" "}
                      <a
                        href="mailto:admin@rccgmzp.com"
                        className="font-semibold text-[#0b1d3a] underline underline-offset-4"
                      >
                        admin@rccgmzp.com
                      </a>
                    </span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5 border-t border-[#0b1d3a]/10 pt-4 text-sm text-[#16325c]">
                <div className="flex items-center gap-2 font-semibold text-[#0b1d3a]">
                  <Clock className="size-4 text-[#9a7209]" aria-hidden="true" />
                  <span>Weekly Worship Times (WAT)</span>
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#475569]">
                  <li>
                    <strong className="text-[#0b1d3a]">
                      Regular Sundays (2nd&ndash;5th):
                    </strong>{" "}
                    7:30 AM &ndash; 9:00 AM, Sunday School 9:00 AM &ndash; 9:45
                    AM, Second Service 9:45 AM &ndash; 11:30 AM
                  </li>
                  <li>
                    <strong className="text-[#0b1d3a]">First Sundays:</strong>{" "}
                    Monthly Thanksgiving live with RCCG Headquarters via Dove TV
                    / YouTube Live
                  </li>
                  <li>
                    <strong className="text-[#0b1d3a]">Tuesdays:</strong> Wisdom
                    Class &middot; 6:30 PM
                  </li>
                  <li>
                    <strong className="text-[#0b1d3a]">
                      Thursdays (2nd&ndash;5th):
                    </strong>{" "}
                    Praise, Power &amp; Pentecost (PPP) &middot; 6:30 PM
                  </li>
                  <li>
                    <strong className="text-[#0b1d3a]">First Thursday:</strong>{" "}
                    Holy Communion with Daddy G.O, Pastor E.A. Adeboye &middot;
                    6:30 PM via YouTube Live
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3.5 text-xs text-[#16325c]">
                <p className="flex items-center gap-2 font-semibold text-[#0b1d3a]">
                  <Lock className="size-3.5 text-[#9a7209]" aria-hidden="true" />
                  <span>Looking for Confidential Prayer?</span>
                </p>
                <p className="mt-1 text-[#475569]">
                  Submit privately via our dedicated{" "}
                  <Link
                    href="/prayer-request"
                    className="font-semibold text-[#0b1d3a] underline underline-offset-4"
                  >
                    Confidential Prayer Request form
                  </Link>
                  .
                </p>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-7">
            <Card tinted className="space-y-5">
              <div className="space-y-1.5 border-b border-[#0b1d3a]/12 pb-4">
                <h2 className="font-display text-2xl font-bold text-[#0b1d3a] sm:text-3xl">
                  Send a Message
                </h2>
                <p className="text-sm text-[#475569]">
                  For membership, department enquiries, parish partnerships, or
                  visitation requests.
                </p>
              </div>
              <ContactForm />
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
