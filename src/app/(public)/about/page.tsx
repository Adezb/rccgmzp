import type { Metadata } from "next";
import { GalleryLightbox } from "@/components/about/GalleryLightbox";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { GalleryItem } from "@/types/database";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Discover the mission, vision, H.I.G.H.E.R. core values, and parish photo gallery of RCCG Mount Zion Parish, Ifako, Gbagada, Lagos.",
};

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
      "Pursuing consecrated living in word, conduct, and worship before God and our community.",
  },
  {
    letter: "I",
    word: "Integrity",
    summary:
      "Upholding transparency, faithfulness, and upright character in stewardship and relationships.",
  },
  {
    letter: "G",
    word: "Godliness",
    summary:
      "Cultivating daily devotion to prayer, scripture, and Christlike compassion.",
  },
  {
    letter: "H",
    word: "Humility",
    summary:
      "Serving one another selflessly in love, honoring Christ above personal ambition.",
  },
  {
    letter: "E",
    word: "Excellence",
    summary:
      "Offering our very best in ministry, hospitality, worship, and parish administration.",
  },
  {
    letter: "R",
    word: "Respect",
    summary:
      "Valuing every person created in God's image with warmth, dignity, and grace.",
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
      <section className="border-b border-[#c59b27]/30 bg-[#0b1d3a] py-14 text-white sm:py-20">
        <div className="mx-auto max-w-7xl space-y-5 px-4 sm:px-6">
          <Badge
            tone="gold"
            className="border-[#f3e4b2]/45 bg-[#16325c] text-[#f3e4b2]"
          >
            Area 15 · Zone 3 · Lagos Province 44
          </Badge>
          <h1
            style={{ fontSize: "var(--text-h1)" }}
            className="font-display font-bold tracking-tight text-white"
          >
            About RCCG Mount Zion Parish
          </h1>
          <p className="prose-devotional text-base leading-relaxed text-white/90 sm:text-lg">
            Rooted in the prophetic promise of{" "}
            <strong className="text-[#f3e4b2]">Obadiah 1:17</strong>, Mount Zion
            Parish is a vibrant parish of The Redeemed Christian Church of God
            located at 45 Yetunde Brown Street, Ifako, Gbagada, Lagos—raising a
            holy, prayerful, and compassionate people for Christ.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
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
          </div>
        </div>
      </section>

      {/* Vision & Mission */}
      <section
        aria-labelledby="vision-heading"
        className="mx-auto max-w-7xl space-y-8 px-4 py-14 sm:px-6 sm:py-18"
      >
        <SectionHeader
          headingId="vision-heading"
          eyebrow="Our Calling"
          title="RCCG Vision & Mission"
          subtitle="As part of The Redeemed Christian Church of God worldwide, Mount Zion Parish is committed to the sixfold Vision & Mission mandate."
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5" tinted>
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

          <Card className="lg:col-span-7">
            <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
              Our Sixfold Mandate
            </h3>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#0b1d3a]">
              {RCCG_VISION_MISSION_POINTS.map((point, index) => (
                <li key={point} className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0b1d3a] text-xs font-bold text-[#f3e4b2]">
                    {index + 1}
                  </span>
                  <span className="text-[#475569]">{point}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </section>

      {/* H.I.G.H.E.R. Core Values */}
      <section
        aria-labelledby="values-heading"
        className="border-y border-[#0b1d3a]/10 bg-[#f2eee6]/65 py-14 sm:py-18"
      >
        <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6">
          <SectionHeader
            headingId="values-heading"
            eyebrow="Our Culture"
            title="H.I.G.H.E.R. Core Values"
            subtitle="Six foundational pillars guiding our worship, leadership, and daily fellowship."
          />

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {HIGHER_VALUES.map((item) => (
              <Card key={item.word} className="space-y-3">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="inline-flex size-10 items-center justify-center rounded-xl bg-[#0b1d3a] font-display text-2xl font-bold text-[#f3e4b2]"
                  >
                    {item.letter}
                  </span>
                  <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                    {item.word}
                  </h3>
                </div>
                <p className="text-sm leading-relaxed text-[#475569]">
                  {item.summary}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Photo Gallery */}
      <section
        aria-labelledby="gallery-heading"
        className="mx-auto max-w-7xl space-y-8 px-4 py-14 sm:px-6 sm:py-18"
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
