import { describe, expect, it } from "vitest";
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
