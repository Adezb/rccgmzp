import { ArrowRight, Users } from "lucide-react";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { JOINING_STEPS, PARISH_DEPARTMENTS } from "@/data/departments";

export const metadata: Metadata = {
  title: "Departments & Ministries",
  description:
    "Serve God and our parish family across 11 active ministry departments at RCCG Mount Zion Parish, Ifako, Gbagada, Lagos.",
};

export default function DepartmentsPage() {
  return (
    <div>
      <section className="border-b border-[#c59b27]/30 bg-[#0b1d3a] py-14 text-white sm:py-20">
        <div className="mx-auto max-w-7xl space-y-4 px-4 sm:px-6">
          <Badge
            tone="gold"
            icon={<Users className="size-3.5" />}
            className="border-[#f3e4b2]/45 bg-[#16325c] text-[#f3e4b2]"
          >
            11 Parish Ministries
          </Badge>
          <h1
            style={{ fontSize: "var(--text-h1)" }}
            className="font-display font-bold tracking-tight text-white"
          >
            Parish Departments &amp; Ministries
          </h1>
          <p className="prose-devotional text-base leading-relaxed text-white/90 sm:text-lg">
            Every believer is gifted for kingdom service. Discover where your
            gifts fit across our eleven active parish departments in RCCG Mount
            Zion Parish.
          </p>
        </div>
      </section>

      {/* 11 Departments Grid */}
      <section
        aria-labelledby="departments-grid-heading"
        className="mx-auto max-w-7xl space-y-8 px-4 py-14 sm:px-6 sm:py-18"
      >
        <SectionHeader
          headingId="departments-grid-heading"
          eyebrow="Serve With Purpose"
          title="Our 11 Ministry Departments"
          subtitle="Dedicated teams stewarding worship, prayer, discipleship, outreach, and hospitality."
        />

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PARISH_DEPARTMENTS.map((dept) => (
            <Card key={dept.name} className="flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <Badge tone="gold">{dept.focus}</Badge>
                <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                  {dept.name}
                </h3>
                <p className="text-sm leading-relaxed text-[#475569]">
                  {dept.description}
                </p>
              </div>
              <p className="border-t border-[#0b1d3a]/10 pt-3 text-xs font-semibold text-[#16325c]">
                {dept.cadence}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* 3-Step Joining Guide */}
      <section
        aria-labelledby="joining-guide-heading"
        className="border-t border-[#0b1d3a]/10 bg-[#f2eee6]/65 py-14 sm:py-18"
      >
        <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6">
          <SectionHeader
            headingId="joining-guide-heading"
            eyebrow="Get Involved"
            title="3-Step Guide to Joining a Department"
            subtitle="Follow these three simple steps to transition from membership into active, consecrated service."
            action={
              <ButtonLink href="/contact" variant="gold" size="lg">
                <span>Express Interest to Serve</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
            }
          />

          <ol className="grid gap-6 md:grid-cols-3">
            {JOINING_STEPS.map((item) => (
              <li key={item.step} className="flex">
                <Card className="flex w-full flex-col space-y-3">
                  <Badge tone="navy" className="w-fit">
                    {item.step}
                  </Badge>
                  <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#475569]">
                    {item.description}
                  </p>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
