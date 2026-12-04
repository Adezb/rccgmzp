import { HeartHandshake, MessageSquareQuote, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { TestimonyForm } from "@/components/testimonies/TestimonyForm";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import {
  formatLagosTestimonyDate,
  isTestimonyCategory,
  TESTIMONY_CATEGORIES,
} from "@/lib/validators/testimony";
import type { PublicTestimony } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Testimonies",
  description:
    "Read inspiring testimonies of God's faithfulness from RCCG Mount Zion Parish, Gbagada, Lagos, or share what the Lord has done for you.",
};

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
      <section className="border-b border-[#c59b27]/30 bg-[#0b1d3a] py-14 text-white sm:py-20">
        <div className="mx-auto max-w-7xl space-y-5 px-4 sm:px-6">
          <Badge
            tone="gold"
            icon={<Sparkles className="size-3.5" />}
            className="border-[#f3e4b2]/45 bg-[#16325c] text-[#f3e4b2]"
          >
            Psalm 107:2 &bull; Let the Redeemed Say So
          </Badge>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-4">
              <h1
                style={{ fontSize: "var(--text-h1)" }}
                className="font-display font-bold tracking-tight text-white"
              >
                Stories of God&apos;s Faithfulness
              </h1>
              <p className="prose-devotional text-base leading-relaxed text-white/90 sm:text-lg">
                Rejoice with our parish family as we celebrate healing,
                provision, deliverance, and answered prayers at Mount Zion
                Parish, Gbagada.
              </p>
            </div>
            <div>
              <ButtonLink href="#share-testimony" variant="gold" size="lg">
                Share Your Testimony
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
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
                {visibleTestimonies.map((item) => (
                  <article key={item.id}>
                    <Card className="space-y-4">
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
                  </article>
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
