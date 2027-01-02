import { describe, expect, it } from "vitest";
import {
  calculateProportionalDimensions,
  IMAGE_BUCKET_MAX_BYTES,
  IMAGE_MAX_HEIGHT,
  IMAGE_MAX_WIDTH,
  IMAGE_TARGET_BYTES,
} from "@/lib/media/compress-image";
import {
  eventFormSchema,
  formatLagosEventDateTime,
  normalizeLagosDateTimeToIso,
  toLagosDateTimeLocalInput,
} from "@/lib/validators/event";
import { galleryItemSchema } from "@/lib/validators/gallery";

describe("Africa/Lagos event timezone & validator", () => {
  it("normalizes datetime-local values as +01:00 and formats back cleanly", () => {
    const iso = normalizeLagosDateTimeToIso("2026-12-06T09:30");
    expect(iso).toBe("2026-12-06T09:30:00+01:00");
    expect(toLagosDateTimeLocalInput(iso)).toBe("2026-12-06T09:30");
    expect(formatLagosEventDateTime(iso!)).toContain("WAT");
  });

  it("rejects invalid calendar dates (e.g. Feb 30)", () => {
    expect(normalizeLagosDateTimeToIso("2026-02-30T10:00")).toBeNull();
  });

  it("accepts nullable theme and optional end_at / flyer_image_url", () => {
    const parsed = eventFormSchema.safeParse({
      title: "Annual Parish Thanksgiving",
      theme: "Overflowing Praise",
      description: "Join Mount Zion Parish for our annual thanksgiving celebration.",
      start_at: "2026-12-13T08:00",
      end_at: "2026-12-13T12:00",
      location: "45 Yetunde Brown Street, Ifako, Gbagada",
      flyer_image_url: "",
      is_featured: true,
      is_published: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.theme).toBe("Overflowing Praise");
      expect(parsed.data.flyer_image_url).toBeNull();
      expect(parsed.data.start_at).toBe("2026-12-13T08:00:00+01:00");
    }
  });

  it("rejects events whose end_at precedes start_at", () => {
    const parsed = eventFormSchema.safeParse({
      title: "Midweek Prayer Convocation",
      theme: "",
      description: "Special midweek intercessory prayer service at the sanctuary.",
      start_at: "2026-12-10T18:30",
      end_at: "2026-12-10T17:30",
      location: "Main Sanctuary",
      flyer_image_url: "",
      is_featured: false,
      is_published: true,
    });

    expect(parsed.success).toBe(false);
  });
});

describe("galleryItemSchema", () => {
  it("validates gallery metadata with HTTPS image URL", () => {
    const parsed = galleryItemSchema.safeParse({
      title: "Zion Basilica Foundation",
      caption: "Sanctuary dedication moment",
      category: "Zion Basilica",
      image_url:
        "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/gallery-media/photo.webp",
      display_order: "2",
      is_published: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.display_order).toBe(2);
      expect(parsed.data.caption).toBe("Sanctuary dedication moment");
    }
  });
});

describe("Event flyer proportional compression bounds", () => {
  it("uses the expected size ceilings and preserves 2600x1500 aspect ratio across fallback steps", () => {
    expect(IMAGE_MAX_WIDTH).toBe(1600);
    expect(IMAGE_MAX_HEIGHT).toBe(1600);
    expect(IMAGE_TARGET_BYTES).toBe(409_600);
    expect(IMAGE_BUCKET_MAX_BYTES).toBe(524_288);

    const sourceRatio = 2600 / 1500;

    const primary = calculateProportionalDimensions(2600, 1500);
    expect(primary).toEqual({ width: 1600, height: 923 });
    expect(Math.abs(primary.width / primary.height - sourceRatio)).toBeLessThan(
      0.001
    );

    const step1200 = calculateProportionalDimensions(2600, 1500, 1200, 1200);
    expect(step1200).toEqual({ width: 1200, height: 692 });
    expect(
      Math.abs(step1200.width / step1200.height - sourceRatio)
    ).toBeLessThan(0.002);

    const step960 = calculateProportionalDimensions(2600, 1500, 960, 960);
    expect(step960).toEqual({ width: 960, height: 554 });
    expect(Math.abs(step960.width / step960.height - sourceRatio)).toBeLessThan(
      0.002
    );
  });

  it("preserves natural aspect ratio without cropping or upscaling for 16:9, 1:1, 3:4, and 4:5 flyers", () => {
    expect(calculateProportionalDimensions(1920, 1080)).toEqual({
      width: 1600,
      height: 900,
    });
    expect(calculateProportionalDimensions(1080, 1080)).toEqual({
      width: 1080,
      height: 1080,
    });
    expect(calculateProportionalDimensions(2000, 2000)).toEqual({
      width: 1600,
      height: 1600,
    });
    expect(calculateProportionalDimensions(1500, 2000)).toEqual({
      width: 1200,
      height: 1600,
    });
    expect(calculateProportionalDimensions(1080, 1350)).toEqual({
      width: 1080,
      height: 1350,
    });
  });
});
