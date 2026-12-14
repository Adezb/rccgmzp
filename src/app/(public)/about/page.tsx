import type { Metadata } from "next";
import { PageHero } from "@/components/PageHero";
import { GalleryLightbox } from "@/components/about/GalleryLightbox";
import { Reveal3D } from "@/components/motion/Reveal3D";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { buildPageMetadata } from "@/lib/metadata";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { GalleryItem } from "@/types/database";

export const revalidate = 60;

export const metadata: Metadata = buildPageMetadata({
  title: "About Us",
  description:
    "Discover the mission, vision, H.I.G.H.E.R. core values, and parish photo gallery of RCCG Mount Zion Parish, Ifako, Gbagada, Lagos.",
  path: "/about",
});

const RCCG_VISION_MISSION_POINTS = [
  "To make heaven.",
  "To take as many people with us.",
  "To have a member of RCCG in every family of all nations.",
  "To accomplish No. 1 above, holiness will be our lifestyle.",
  "To accomplish No. 2 and 3 above, we will plant churches within five minutes walking distance in every city and town of developing countries and within five minutes driving distance in every city and town of developed countries.",
  "We will pursue these objectives until every nation in the world is reached for the Lord Jesus Christ.",
] as const;

const HIGHER_VALUES = [
  {
    letter: "H",
    word: "Holiness",
    summary:
      "Living consecrated, set-apart lives for God with Jesus Christ as our foundation.",
  },
  {
    letter: "I",
    word: "Intentionality",
    summary:
      "Living purposefully—being deliberate in prayer, kingdom service, and our daily walk with God.",
  },
  {
    letter: "G",
    word: "God-Fearing & Self-Discipline",
    summary:
      "Honoring God with deep reverence and exercising personal discipline to walk in obedience to Him.",
  },
  {
    letter: "H",
    word: "Humility & Respectability",
    summary:
      "Serving with a humble heart, treating everyone with respect, and carrying ourselves with godly character.",
  },
  {
    letter: "E",
    word: "Encouragement & Excellence",
    summary:
      "Lifting one another up in love and offering God our very best in worship and service.",
  },
  {
    letter: "R",
    word: "Resourcefulness",
    summary:
      "Wisely stewarding the gifts, talents, and resources God has entrusted to us for His glory.",
  },
] as const;

export default async function AboutPage() {
  let galleryItems: GalleryItem[] = [];

  const supabase = createSupabasePublicClient();
  if (supabase) {
    const { data } = await supabase
      .from("gallery_items")
      .select("*")
      .eq("is_published", true)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(24);

    galleryItems = data ?? [];
  }

  return (
    <div>
      {/* Hero Banner */}
      <PageHero
        badge="Area 15 · Zone 3 · Lagos Province 44"
        title="About RCCG Mount Zion Parish"
        subtitle={
          <>
            Rooted in the prophetic promise of{" "}
            <strong className="text-[#f3e4b2]">Obadiah 1:17</strong>, Mount Zion
            Parish is a vibrant parish of The Redeemed Christian Church of God
            located at 45 Yetunde Brown Street, Ifako, Gbagada, Lagos—raising a
            holy, prayerful, and compassionate people for Christ.
          </>
        }
        imageSrc="/images/hero-about.webp"
        imageAlt="RCCG Mount Zion Parish sanctuary and congregation in Ifako, Gbagada, Lagos"
        actions={
          <>
            <ButtonLink href="/departments" variant="gold">
              Explore Ministries
            </ButtonLink>
            <ButtonLink
              href="/contact"
              variant="secondary"
              className="border-white/35 bg-white/10 text-white hover:bg-white/20"
            >
              Visit or Contact Us
            </ButtonLink>
          </>
        }
      />

      {/* Vision & Mission */}
      <section
        aria-labelledby="vision-heading"
        className="mx-auto max-w-7xl space-y-8 overflow-x-clip px-4 py-14 sm:px-6 sm:py-18"
      >
        <SectionHeader
          headingId="vision-heading"
          eyebrow="Our Calling"
          title="RCCG Vision & Mission"
          subtitle="As part of The Redeemed Christian Church of God worldwide, Mount Zion Parish is committed to the sixfold Vision & Mission mandate."
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <Reveal3D className="h-full lg:col-span-5" delay={0}>
            <Card className="h-full" tinted>
              <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                Our Parish Heritage
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#475569]">
                Serving families across Ifako, Gbagada, and Lagos Mainland, RCCG
                Mount Zion Parish fosters strong biblical discipleship, fervent
                midweek prayer, youth empowerment, and compassionate community
                outreach—while looking ahead in faith to the completion of the
                Zion Basilica sanctuary.
              </p>
            </Card>
          </Reveal3D>

          <Reveal3D className="h-full lg:col-span-7" delay={0.08}>
            <Card className="h-full">
              <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                Our Sixfold Mandate
              </h3>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#0b1d3a]">
                {RCCG_VISION_MISSION_POINTS.map((point, index) => (
                  <Reveal3D
                    as="li"
                    key={point}
                    delay={0.04 * index}
                    y={10}
                    rotateX={2}
                    className="flex items-start gap-3"
                  >
                    <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0b1d3a] text-xs font-bold text-[#f3e4b2]">
                      {index + 1}
                    </span>
                    <span className="text-[#475569]">{point}</span>
                  </Reveal3D>
                ))}
              </ol>
            </Card>
          </Reveal3D>
        </div>
      </section>

      {/* H.I.G.H.E.R. Core Values */}
      <section
        aria-labelledby="values-heading"
        className="overflow-x-clip border-y border-[#0b1d3a]/10 bg-[#f2eee6]/65 py-14 sm:py-18"
      >
        <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6">
          <SectionHeader
            headingId="values-heading"
            eyebrow="Our Culture"
            title="H.I.G.H.E.R. Core Values"
            subtitle="At RCCG Mount Zion Parish, we choose to live H.I.G.H.E.R.—raising godly people for impact to the glory of God."
          />

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {HIGHER_VALUES.map((item, index) => (
              <Reveal3D
                key={item.word}
                className="h-full"
                delay={index * 0.06}
              >
                <TiltCard3D className="h-full" maxTilt={5} liftY={-6}>
                  <Card
                    preserve3d
                    className="group flex h-full flex-col gap-3 transition-[border-color,box-shadow] duration-300 hover:border-[#c59b27]/70 hover:shadow-md"
                  >
                    <div className="flex items-start gap-3 transform-3d">
                      <span
                        aria-hidden="true"
                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#0b1d3a] font-display text-2xl font-bold text-[#f3e4b2] shadow-sm transition-shadow duration-300 [transform:translateZ(24px)] group-hover:ring-2 group-hover:ring-[#c59b27]/70 group-hover:shadow-[0_0_20px_rgba(197,155,39,0.28)]"
                      >
                        {item.letter}
                      </span>
                      <h3 className="min-w-0 pt-1 font-display text-2xl leading-tight font-bold text-[#0b1d3a]">
                        {item.word}
                      </h3>
                    </div>
                    <p className="text-sm leading-relaxed text-[#475569]">
                      {item.summary}
                    </p>
                  </Card>
                </TiltCard3D>
              </Reveal3D>
            ))}
          </div>
        </div>
      </section>

      {/* Photo Gallery */}
      <section
        aria-labelledby="gallery-heading"
        className="mx-auto max-w-7xl space-y-8 overflow-x-clip px-4 py-14 sm:px-6 sm:py-18"
      >
        <SectionHeader
          headingId="gallery-heading"
          eyebrow="Parish Life"
          title="Parish Photo Gallery"
          subtitle="Moments of worship, fellowship, outreach, and sanctuary building milestones."
        />

        <GalleryLightbox items={galleryItems} />
      </section>
    </div>
  );
}
