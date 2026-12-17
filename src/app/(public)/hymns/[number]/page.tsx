import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HymnReaderClient } from "@/components/hymns/HymnReaderClient";
import { getPublishedHymnByNumber } from "@/lib/hymns/queries";
import { buildPageMetadata } from "@/lib/metadata";

export const dynamic = "force-dynamic";

interface HymnDetailPageProps {
  params: Promise<{ number: string }>;
}

function parseHymnNumber(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 9999) {
    return null;
  }
  return parsed;
}

export async function generateMetadata({
  params,
}: HymnDetailPageProps): Promise<Metadata> {
  const { number } = await params;
  const hymnNumber = parseHymnNumber(number);
  if (hymnNumber === null) {
    return buildPageMetadata({
      title: "Hymn Not Found",
      description: "Requested RCCG hymn could not be found.",
      path: `/hymns/${number}`,
    });
  }

  const hymn = await getPublishedHymnByNumber(hymnNumber);
  if (!hymn) {
    return buildPageMetadata({
      title: `Hymn #${hymnNumber}`,
      description: `Read RCCG Mount Zion Parish Hymn #${hymnNumber} in English and Yoruba offline.`,
      path: `/hymns/${hymnNumber}`,
    });
  }

  const title = hymn.title_yo
    ? `Hymn #${hymn.hymn_number} — ${hymn.title_en} (${hymn.title_yo})`
    : `Hymn #${hymn.hymn_number} — ${hymn.title_en}`;

  return buildPageMetadata({
    title,
    description:
      hymn.stanzas_en[0]?.lines.join(" ") ??
      `Sing RCCG Hymn #${hymn.hymn_number} offline with RCCG Mount Zion Parish.`,
    path: `/hymns/${hymn.hymn_number}`,
  });
}

export default async function HymnDetailPage({ params }: HymnDetailPageProps) {
  const { number } = await params;
  const hymnNumber = parseHymnNumber(number);
  if (hymnNumber === null) {
    notFound();
  }

  const hymn = await getPublishedHymnByNumber(hymnNumber);

  return <HymnReaderClient hymnNumber={hymnNumber} initialHymn={hymn} />;
}
