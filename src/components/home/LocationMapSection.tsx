import { ExternalLink, Mail, MapPin } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";

const MAP_EMBED_SRC =
  "https://maps.google.com/maps?q=45%20Yetunde%20Brown%20Street%2C%20Ifako%2C%20Gbagada%2C%20Lagos%2C%20Nigeria&t=&z=16&ie=UTF8&iwloc=&output=embed";

const MAP_DIRECTIONS_URL =
  "https://www.google.com/maps/search/?api=1&query=45+Yetunde+Brown+Street,+Ifako,+Gbagada,+Lagos,+Nigeria";

export function LocationMapSection() {
  return (
    <section
      id="visit-us"
      aria-labelledby="visit-heading"
      className="border-t border-[#0b1d3a]/10 bg-[#f2eee6]/55 py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6">
        <SectionHeader
          headingId="visit-heading"
          eyebrow="Visit Mount Zion"
          title="Worship With Us in Ifako, Gbagada"
          subtitle="We look forward to welcoming you and your family into God's presence."
        />

        <div className="grid items-stretch gap-6 lg:grid-cols-12">
          <Card className="flex flex-col justify-between space-y-6 lg:col-span-5">
            <div className="space-y-4">
              <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                Parish Sanctuary Address
              </h3>

              <p className="flex items-start gap-3 text-base text-[#0b1d3a]">
                <MapPin
                  aria-hidden="true"
                  className="mt-1 size-5 shrink-0 text-[#9a7209]"
                />
                <span>
                  45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria
                </span>
              </p>

              <div className="space-y-2 border-t border-[#0b1d3a]/10 pt-4 text-sm text-[#475569]">
                <p className="flex items-center gap-2.5">
                  <Mail
                    aria-hidden="true"
                    className="size-4 shrink-0 text-[#9a7209]"
                  />
                  <span>
                    General inquiries:{" "}
                    <a
                      href="mailto:info@rccgmzp.com"
                      className="font-semibold text-[#16325c] underline underline-offset-4"
                    >
                      info@rccgmzp.com
                    </a>
                  </span>
                </p>
                <p className="flex items-center gap-2.5">
                  <Mail
                    aria-hidden="true"
                    className="size-4 shrink-0 text-[#9a7209]"
                  />
                  <span>
                    Prayer support:{" "}
                    <a
                      href="mailto:prayer@rccgmzp.com"
                      className="font-semibold text-[#16325c] underline underline-offset-4"
                    >
                      prayer@rccgmzp.com
                    </a>
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <a
                href={MAP_DIRECTIONS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#0b1d3a] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#16325c]"
              >
                <span>Open Directions</span>
                <ExternalLink aria-hidden="true" className="size-4" />
              </a>
              <ButtonLink href="/contact" variant="secondary">
                Contact Parish Office
              </ButtonLink>
            </div>
          </Card>

          <div className="overflow-hidden rounded-2xl border border-[#0b1d3a]/15 bg-white shadow-xs lg:col-span-7">
            <iframe
              src={MAP_EMBED_SRC}
              title="Map showing RCCG Mount Zion Parish, 45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="aspect-[16/10] h-full min-h-[300px] w-full border-0"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
