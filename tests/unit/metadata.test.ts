import { afterEach, describe, expect, it } from "vitest";
import {
  buildPageMetadata,
  DEFAULT_OG_IMAGE,
  DEFAULT_SITE_URL,
  getSiteUrl,
  SITE_NAME,
} from "@/lib/metadata";

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

afterEach(() => {
  if (originalSiteUrl === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
  }
});

describe("metadata helper", () => {
  it("exposes landscape 1200x630 og-default.jpg metadata", () => {
    expect(DEFAULT_OG_IMAGE).toEqual({
      url: "/images/og-default.jpg",
      width: 1200,
      height: 630,
      alt: "RCCG Mount Zion Parish — Area 15, Zone 3, LP 44, Ifako, Gbagada, Lagos",
    });
  });

  it("resolves metadataBase URL safely with fallback to https://rccgmzp.com", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(getSiteUrl().toString()).toBe(`${DEFAULT_SITE_URL}/`);

    process.env.NEXT_PUBLIC_SITE_URL = "https://staging.rccgmzp.com";
    expect(getSiteUrl().toString()).toBe("https://staging.rccgmzp.com/");

    process.env.NEXT_PUBLIC_SITE_URL = "   ";
    expect(getSiteUrl().toString()).toBe(`${DEFAULT_SITE_URL}/`);

    process.env.NEXT_PUBLIC_SITE_URL = "not-a-valid-url";
    expect(getSiteUrl().toString()).toBe(`${DEFAULT_SITE_URL}/`);
  });

  it("includes DEFAULT_OG_IMAGE on child openGraph and twitter blocks", () => {
    const metadata = buildPageMetadata({
      title: "About Us",
      description: "Parish mission and vision.",
      path: "/about",
    });

    expect(metadata.title).toBe("About Us");
    expect(metadata.description).toBe("Parish mission and vision.");
    expect(metadata.openGraph).toEqual({
      title: `About Us | ${SITE_NAME}`,
      description: "Parish mission and vision.",
      url: "/about",
      siteName: SITE_NAME,
      type: "website",
      locale: "en_NG",
      images: [DEFAULT_OG_IMAGE],
    });
    expect(metadata.twitter).toEqual({
      card: "summary_large_image",
      title: `About Us | ${SITE_NAME}`,
      description: "Parish mission and vision.",
      images: ["/images/og-default.jpg"],
    });
  });

  it("preserves custom sermon cover URLs and falls back when null or blank", () => {
    const customUrl =
      "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/sermon-covers/cover.webp";
    const withCover = buildPageMetadata({
      title: "Walk in Holiness",
      description: "Sunday sermon devotional.",
      path: "/sermons/walk-in-holiness",
      imageUrl: customUrl,
      imageAlt: "Cover artwork for Walk in Holiness",
      type: "article",
    });

    expect(withCover.openGraph).toMatchObject({
      type: "article",
      url: "/sermons/walk-in-holiness",
      images: [{ url: customUrl, alt: "Cover artwork for Walk in Holiness" }],
    });
    expect(withCover.twitter).toMatchObject({
      card: "summary_large_image",
      images: [customUrl],
    });

    const withoutCover = buildPageMetadata({
      title: "Text Only Sermon",
      description: "Text devotional.",
      path: "/sermons/text-only-sermon",
      imageUrl: null,
      type: "article",
    });

    expect(withoutCover.openGraph).toMatchObject({
      images: [DEFAULT_OG_IMAGE],
    });
    expect(withoutCover.twitter).toMatchObject({
      images: ["/images/og-default.jpg"],
    });
  });
});
