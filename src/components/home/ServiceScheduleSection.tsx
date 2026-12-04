import { Clock, Radio, Sun, Tv } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";

export function ServiceScheduleSection() {
  return (
    <section
      id="worship-schedule"
      aria-labelledby="schedule-heading"
      className="border-y border-[#0b1d3a]/10 bg-[#f2eee6]/65 py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6">
        <SectionHeader
          headingId="schedule-heading"
          eyebrow="Gather With Us"
          title="Weekly & Monthly Service Schedule"
          subtitle="Join our regular in-person sanctuary services in Ifako, Gbagada, and our monthly live online transmissions with RCCG Headquarters."
        />

        <div className="grid gap-6 lg:grid-cols-3">
          {/* 1. Regular Sundays */}
          <Card className="flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="navy" icon={<Sun className="size-3.5" />}>
                  In-Person Sanctuary
                </Badge>
              </div>
              <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                Regular Sundays (2nd – 5th Sundays)
              </h3>
              <dl className="divide-y divide-[#0b1d3a]/10 text-sm">
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="font-semibold text-[#0b1d3a]">First Service</dt>
                  <dd className="font-medium text-[#475569]">
                    7:30 AM – 9:00 AM
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="font-semibold text-[#0b1d3a]">Sunday School</dt>
                  <dd className="font-medium text-[#475569]">
                    9:00 AM – 9:45 AM
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="font-semibold text-[#0b1d3a]">Second Service</dt>
                  <dd className="font-medium text-[#475569]">
                    9:45 AM – 11:30 AM
                  </dd>
                </div>
              </dl>
            </div>
            <p className="mt-4 text-xs font-medium text-[#475569]">
              45 Yetunde Brown Street, Ifako, Gbagada, Lagos
            </p>
          </Card>

          {/* 2. First Sundays */}
          <Card className="flex flex-col justify-between border-[#9a7209]/35 bg-[#0b1d3a] text-white">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Badge
                  tone="gold"
                  icon={<Tv className="size-3.5" />}
                  className="border-[#f3e4b2]/45 bg-[#16325c] text-[#f3e4b2]"
                >
                  Monthly HQ Transmission
                </Badge>
              </div>
              <h3 className="font-display text-2xl font-bold text-white">
                First Sundays (Monthly Thanksgiving Service)
              </h3>
              <p className="text-sm leading-relaxed text-white/90">
                Every first Sunday of the month, our congregation connects for
                the live online transmission with RCCG Headquarters via{" "}
                <strong className="text-[#f3e4b2]">Dove TV</strong> or{" "}
                <strong className="text-[#f3e4b2]">YouTube Live</strong>.
              </p>
            </div>
            <p className="mt-6 border-t border-white/15 pt-3 text-xs font-semibold text-[#f3e4b2]">
              Broadcast Channels: Dove TV · YouTube Live
            </p>
          </Card>

          {/* 3. Midweek Services */}
          <Card className="flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="crimson" icon={<Clock className="size-3.5" />}>
                  Midweek Fellowship
                </Badge>
              </div>
              <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                Midweek Services
              </h3>
              <dl className="divide-y divide-[#0b1d3a]/10 text-sm">
                <div className="space-y-1 py-3">
                  <dt className="font-semibold text-[#0b1d3a]">
                    Tuesdays · Wisdom Class
                  </dt>
                  <dd className="text-[#475569]">6:30 PM</dd>
                </div>
                <div className="space-y-1 py-3">
                  <dt className="font-semibold text-[#0b1d3a]">
                    Thursdays (2nd – 5th Thursdays) · Praise, Power &amp;
                    Pentecost (PPP)
                  </dt>
                  <dd className="text-[#475569]">6:30 PM</dd>
                </div>
                <div className="space-y-1 py-3">
                  <dt className="flex items-center gap-1.5 font-semibold text-[#0b1d3a]">
                    <Radio
                      aria-hidden="true"
                      className="size-4 shrink-0 text-[#8b1e2d]"
                    />
                    <span>
                      First Thursday of Every Month · Holy Communion Service with
                      Daddy G.O, Pastor E.A. Adeboye
                    </span>
                  </dt>
                  <dd className="text-[#475569]">
                    6:30 PM — Live online transmission via{" "}
                    <strong className="text-[#0b1d3a]">YouTube Live</strong>
                  </dd>
                </div>
              </dl>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
