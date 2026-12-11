import type { Metadata } from "next";

export const SITE_NAME = "RCCG Mount Zion Parish";
export const DEFAULT_SITE_URL = "https://rccgmzp.com";
export const DEFAULT_OG_IMAGE_PATH = "/images/og-default.jpg";

export const DEFAULT_OG_IMAGE = {
  url: DEFAULT_OG_IMAGE_PATH,
  width: 1200,
  height: 630,
  alt: "RCCG Mount Zion Parish — Area 15, Zone 3, LP 44, Ifako, Gbagada, Lagos",
} as const;

export function getSiteUrl(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) {
    return new URL(DEFAULT_SITE_URL);
  }
  try {
    return new URL(raw);
  } catch {
    return new URL(DEFAULT_SITE_URL);
  }
}

interface PageMetadataOptions {
  title: string;
  description: string;
  path: string;
  imageUrl?: string | null;
  imageAlt?: string;
  type?: "website" | "article";
}

export function buildPageMetadata({
  title,
  description,
  path,
  imageUrl,
  imageAlt,
  type = "website",
}: PageMetadataOptions): Metadata {
  const fullTitle = `${title} | ${SITE_NAME}`;
  const trimmedImageUrl = imageUrl?.trim();
  const ogImage = trimmedImageUrl
    ? {
        url: trimmedImageUrl,
        alt: imageAlt ?? title,
      }
    : DEFAULT_OG_IMAGE;

  return {
    title,
    description,
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: SITE_NAME,
      type,
      locale: "en_NG",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [trimmedImageUrl || DEFAULT_OG_IMAGE.url],
    },
  };
}
