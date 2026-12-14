import { HeartHandshake, MessageSquareQuote, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { Reveal3D } from "@/components/motion/Reveal3D";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
import { ShareTestimonyButton } from "@/components/testimonies/ShareTestimonyButton";
import { TestimonyForm } from "@/components/testimonies/TestimonyForm";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { buildPageMetadata } from "@/lib/metadata";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import {
  formatLagosTestimonyDate,
  isTestimonyCategory,
  TESTIMONY_CATEGORIES,
} from "@/lib/validators/testimony";
import type { PublicTestimony } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Testimonies",
  description:
    "Read inspiring testimonies of God's faithfulness from RCCG Mount Zion Parish, Gbagada, Lagos, or share what the Lord has done for you.",
  path: "/testimonies",
});

interface TestimoniesPageProps {
  searchParams: Promise<{ category?: string }>;
}

export default async function TestimoniesPage({
  searchParams,
}: TestimoniesPageProps) {
  const params = await searchParams;
  const rawCategory = params.category ?? "";
  const selectedCategory = isTestimonyCategory(rawCategory) ? rawCategory : null;

  let allTestimonies: PublicTestimony[] = [];

  const supabase = createSupabasePublicClient();
  if (supabase) {
    // ADR-0002: Public testimonies MUST query solely via the SECURITY DEFINER RPC.
    const { data } = await supabase.rpc("get_public_testimonies", {
      p_limit: 50,
      p_offset: 0,
    });
    allTestimonies = data ?? [];
  }

  const visibleTestimonies = selectedCategory
    ? allTestimonies.filter((item) => item.category === selectedCategory)
    : allTestimonies;

  const filterLinkClass = (active: boolean) =>
    `inline-flex min-h-11 items-center rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
      active
        ? "border-[#0b1d3a] bg-[#0b1d3a] text-white"
        : "border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
    }`;

  return (
    <div>
      <PageHero
        badge={<>Psalm 107:2 &bull; Let the Redeemed Say So</>}
        badgeIcon={<Sparkles className="size-3.5" />}
        title="Stories of God's Faithfulness"
        subtitle="Rejoice with our parish family as we celebrate healing, provision, deliverance, and answered prayers at Mount Zion Parish, Gbagada."
        imageSrc="/images/hero-testimonies.webp"
        imageAlt="Congregation rejoicing in thanksgiving and praise at RCCG Mount Zion Parish"
        hideImageOnMobile
        actions={<ShareTestimonyButton />}
      />

      <section className="mx-auto max-w-7xl overflow-x-clip px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="space-y-8 lg:col-span-7">
            <SectionHeader
              eyebrow="Verified Praise Reports"
              title="Parish Testimonies"
              subtitle="Every online testimony is reviewed by our Parish Pastorate. You may also submit privately for Sunday Thanksgiving Service reading."
              headingId="parish-testimonies-heading"
            />

            <nav aria-label="Testimony categories" className="flex flex-wrap gap-2">
              <Link
                href="/testimonies"
                aria-current={selectedCategory === null ? "page" : undefined}
                className={filterLinkClass(selectedCategory === null)}
              >
                All Categories
              </Link>
              {TESTIMONY_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <Link
                    key={category}
                    href={`/testimonies?category=${encodeURIComponent(category)}`}
                    aria-current={active ? "page" : undefined}
                    className={filterLinkClass(active)}
                  >
                    {category}
                  </Link>
                );
              })}
            </nav>

            {visibleTestimonies.length === 0 ? (
              <Card tinted className="space-y-4 py-10 text-center">
                <MessageSquareQuote
                  className="mx-auto size-10 text-[#9a7209]"
                  aria-hidden="true"
                />
                <div className="space-y-2">
                  <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                    {selectedCategory
                      ? `No ${selectedCategory} testimonies published yet`
                      : "Testimonies are updated regularly"}
                  </h3>
                  <p className="mx-auto max-w-md text-sm leading-relaxed text-[#475569]">
                    {selectedCategory
                      ? "Check another category or be the first to encourage the congregation with what God has done."
                      : "Has the Lord answered your prayer or touched your family? Share your praise report using the form alongside this wall."}
                  </p>
                </div>
                {selectedCategory ? (
                  <div>
                    <ButtonLink href="/testimonies" variant="secondary" size="md">
                      View All Categories
                    </ButtonLink>
                  </div>
                ) : null}
              </Card>
            ) : (
              <div className="space-y-5">
                {visibleTestimonies.map((item, index) => (
                  <Reveal3D
                    key={item.id}
                    as="article"
                    delay={Math.min(index, 4) * 0.06}
                  >
                    <TiltCard3D maxTilt={2.5} liftY={-4}>
                      <Card className="space-y-4 transition-shadow duration-300 hover:shadow-md">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge tone="gold">{item.category}</Badge>
                          <time
                            dateTime={item.created_at}
                            className="text-xs font-medium text-[#475569]"
                          >
                            {formatLagosTestimonyDate(item.created_at)}
                          </time>
                        </div>

                        <h3 className="font-display text-2xl font-bold leading-snug text-[#0b1d3a]">
                          {item.title}
                        </h3>

                        <p className="prose-devotional whitespace-pre-line text-sm leading-relaxed text-[#16325c] sm:text-base">
                          {item.body}
                        </p>

                        <footer className="border-t border-[#0b1d3a]/10 pt-3 text-sm font-semibold text-[#0b1d3a]">
                          &mdash; {item.display_name}
                        </footer>
                      </Card>
                    </TiltCard3D>
                  </Reveal3D>
                ))}
              </div>
            )}
          </div>

          <aside
            id="share-testimony"
            aria-labelledby="share-testimony-heading"
            className="lg:sticky lg:top-24 lg:col-span-5"
          >
            <Card tinted className="space-y-5">
              <div className="space-y-2 border-b border-[#0b1d3a]/12 pb-4">
                <div className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-[#705103] uppercase">
                  <HeartHandshake className="size-4 text-[#9a7209]" aria-hidden="true" />
                  <span>No Login Required</span>
                </div>
                <h2
                  id="share-testimony-heading"
                  className="font-display text-2xl font-bold text-[#0b1d3a] sm:text-3xl"
                >
                  Share Your Testimony
                </h2>
                <p className="text-sm leading-relaxed text-[#475569]">
                  Tell the parish what the Lord has done. Choose whether your
                  testimony may be read during Sunday service, published online,
                  or both.
                </p>
              </div>

              <TestimonyForm />
            </Card>
          </aside>
        </div>
      </section>
    </div>
  );
}
