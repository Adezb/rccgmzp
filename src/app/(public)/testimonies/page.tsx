import { HeartHandshake, MessageSquareQuote, Sparkles, Volume2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { AmenButton } from "@/components/engagement/AmenButton";
import { Reveal3D } from "@/components/motion/Reveal3D";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
import { PublicTestimonyAudioPlayer } from "@/components/testimonies/PublicTestimonyAudioPlayer";
import { ShareTestimonyButton } from "@/components/testimonies/ShareTestimonyButton";
import { TestimonyForm } from "@/components/testimonies/TestimonyForm";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { buildPageMetadata } from "@/lib/metadata";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import {
  formatLagosTestimonyDate,
  isTestimonyCategory,
  TESTIMONY_CATEGORIES,
} from "@/lib/validators/testimony";
import { TESTIMONY_AUDIO_BUCKET } from "@/lib/validators/testimony-audio";
import type { PublicTestimony } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Testimonies",
  description:
    "Read and listen to inspiring testimonies of God's faithfulness from RCCG Mount Zion Parish, Gbagada, Lagos, or share what the Lord has done for you.",
  path: "/testimonies",
});

const PUBLIC_AUDIO_SIGNED_TTL_SECONDS = 7200; // 2 hours

interface TestimoniesPageProps {
  searchParams: Promise<{ category?: string }>;
}

async function resolvePublicAudioSignedUrls(
  publicRows: readonly PublicTestimony[]
): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  const audioIds = publicRows
    .filter((item) => item.has_public_audio)
    .map((item) => item.id);

  if (audioIds.length === 0) {
    return result;
  }

  try {
    const adminClient = createSupabaseAdminClient();
    const { data: audioRows, error } = await adminClient
      .from("testimonies")
      .select("id, audio_storage_path")
      .in("id", audioIds)
      .eq("status", "approved")
      .eq("consent_publish_online", true)
      .eq("audio_public_consent", true)
      .not("audio_storage_path", "is", null);

    if (error || !audioRows || audioRows.length === 0) {
      return result;
    }

    const pathToIds = new Map<string, string[]>();
    const paths: string[] = [];
    for (const row of audioRows) {
      if (!row.audio_storage_path) continue;
      if (!pathToIds.has(row.audio_storage_path)) {
        pathToIds.set(row.audio_storage_path, []);
        paths.push(row.audio_storage_path);
      }
      pathToIds.get(row.audio_storage_path)!.push(row.id);
    }

    if (paths.length === 0) {
      return result;
    }

    const { data: signedList, error: signError } = await adminClient.storage
      .from(TESTIMONY_AUDIO_BUCKET)
      .createSignedUrls(paths, PUBLIC_AUDIO_SIGNED_TTL_SECONDS);

    if (signError || !signedList) {
      console.error(
        "[testimonies] createSignedUrls failed:",
        signError?.message ?? "No data returned"
      );
      return result;
    }

    for (const entry of signedList) {
      if (!entry.path) continue;
      const ids = pathToIds.get(entry.path) ?? [];
      const safeUrl = !entry.error && entry.signedUrl ? entry.signedUrl : null;
      for (const id of ids) {
        result.set(id, safeUrl);
      }
    }
  } catch (err) {
    console.error(
      "[testimonies] public audio signing error:",
      err instanceof Error ? err.message : "Unknown error"
    );
  }

  return result;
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

  const signedAudioById = await resolvePublicAudioSignedUrls(visibleTestimonies);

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
              subtitle="Every online testimony is reviewed by our Parish Pastorate. You may also share a voice note or submit privately for Sunday Thanksgiving Service."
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
                {visibleTestimonies.map((item, index) => {
                  const hasBody = Boolean(item.body?.trim());
                  const hasSummary = Boolean(item.pulpit_summary?.trim());
                  const signedUrl = item.has_public_audio
                    ? (signedAudioById.get(item.id) ?? null)
                    : null;

                  return (
                    <Reveal3D
                      key={item.id}
                      as="article"
                      delay={Math.min(index, 4) * 0.06}
                    >
                      <TiltCard3D maxTilt={2.5} liftY={-4}>
                        <Card className="space-y-4 transition-shadow duration-300 hover:shadow-md">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone="gold">{item.category}</Badge>
                              {item.has_public_audio ? (
                                <Badge
                                  tone="navy"
                                  icon={<Volume2 className="size-3" />}
                                >
                                  Voice
                                </Badge>
                              ) : null}
                            </div>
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

                          {item.has_public_audio ? (
                            <PublicTestimonyAudioPlayer
                              signedUrl={signedUrl}
                              durationSeconds={item.audio_duration_seconds}
                              title={item.title}
                            />
                          ) : null}

                          {hasBody ? (
                            <p className="prose-devotional whitespace-pre-line text-sm leading-relaxed text-[#16325c] sm:text-base">
                              {item.body}
                            </p>
                          ) : null}

                          {hasSummary ? (
                            <div
                              className={
                                hasBody
                                  ? "rounded-xl border-l-4 border-[#c59b27] bg-[#faf9f6] px-4 py-3"
                                  : undefined
                              }
                            >
                              {hasBody ? (
                                <p className="mb-1 text-xs font-bold tracking-wide text-[#705103] uppercase">
                                  Summary
                                </p>
                              ) : null}
                              <p className="prose-devotional whitespace-pre-line text-sm leading-relaxed text-[#16325c] sm:text-base">
                                {item.pulpit_summary}
                              </p>
                            </div>
                          ) : null}

                          {!hasBody && !hasSummary && !item.has_public_audio ? (
                            <p className="text-sm italic text-[#475569]">
                              Shared privately with the Parish Pastorate. A
                              summary will appear here shortly.
                            </p>
                          ) : null}

                          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#0b1d3a]/10 pt-3">
                            <span className="text-sm font-semibold text-[#0b1d3a]">
                              &mdash; {item.display_name}
                            </span>
                            <AmenButton
                              targetType="testimony"
                              targetId={item.id}
                              initialCount={item.amen_count ?? 0}
                              label="Amen"
                              size="sm"
                            />
                          </footer>
                        </Card>
                      </TiltCard3D>
                    </Reveal3D>
                  );
                })}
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
                  Write or record what the Lord has done (up to 3 minutes).
                  Choose whether your testimony may be shared during Sunday
                  service, published online, or both.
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
