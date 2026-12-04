import { describe, expect, it } from "vitest";
import {
  extractClientIpFromHeaders,
  hashClientIp,
  isHoneypotTriggered,
} from "@/lib/security/rate-limit-helpers";
import {
  TESTIMONY_CATEGORIES,
  testimonyFormSchema,
} from "@/lib/validators/testimony";

const BASE_VALID_TESTIMONY = {
  author_name: "Brother Samuel Okafor",
  author_email: "samuel@example.com",
  author_phone: "+2348012345678",
  category: TESTIMONY_CATEGORIES[0],
  title: "Complete Healing After Surgery",
  body: "I want to thank the Almighty God for successful surgery and rapid recovery without complications.",
  is_anonymous: false,
  consent_read_in_service: true,
  consent_publish_online: true,
};

describe("testimonyFormSchema", () => {
  it("accepts service-reading consent only when online publication is unchecked", () => {
    const parsed = testimonyFormSchema.safeParse({
      ...BASE_VALID_TESTIMONY,
      author_email: "",
      author_phone: "",
      consent_read_in_service: true,
      consent_publish_online: false,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.author_email).toBeNull();
      expect(parsed.data.author_phone).toBeNull();
      expect(parsed.data.consent_read_in_service).toBe(true);
      expect(parsed.data.consent_publish_online).toBe(false);
    }
  });

  it("accepts online-only anonymous publication", () => {
    const parsed = testimonyFormSchema.safeParse({
      ...BASE_VALID_TESTIMONY,
      is_anonymous: true,
      consent_read_in_service: false,
      consent_publish_online: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.is_anonymous).toBe(true);
      expect(parsed.data.consent_read_in_service).toBe(false);
      expect(parsed.data.consent_publish_online).toBe(true);
    }
  });

  it("rejects submissions where neither sharing permission checkbox is selected", () => {
    const parsed = testimonyFormSchema.safeParse({
      ...BASE_VALID_TESTIMONY,
      consent_read_in_service: false,
      consent_publish_online: false,
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.flatten().fieldErrors.consent_read_in_service?.[0]).toContain(
        "at least one permission"
      );
    }
  });

  it("rejects categories outside the schema CHECK constraint", () => {
    const parsed = testimonyFormSchema.safeParse({
      ...BASE_VALID_TESTIMONY,
      category: "Other Category",
    });

    expect(parsed.success).toBe(false);
  });
});

describe("rate-limit & honeypot helpers", () => {
  it("computes deterministic salted HMAC-SHA256 digests without leaking raw IP", () => {
    const salt = "0123456789abcdef0123456789abcdef";
    const ip = "197.210.76.42";
    const hashA = hashClientIp(ip, salt);
    const hashB = hashClientIp(`  ${ip}  `, salt);
    const hashDifferentIp = hashClientIp("102.89.45.10", salt);

    expect(hashA).toHaveLength(64);
    expect(hashA).toBe(hashB);
    expect(hashA).not.toContain(ip);
    expect(hashA).not.toBe(hashDifferentIp);
  });

  it("extracts client IP across proxy headers with safe fallback", () => {
    const forwarded = new Headers({
      "x-forwarded-for": " 197.210.1.5 , 10.0.0.2 ",
    });
    expect(extractClientIpFromHeaders(forwarded)).toBe("197.210.1.5");

    const realIp = new Headers({
      "x-real-ip": "102.88.34.12",
      "x-forwarded-for": "1.2.3.4",
    });
    expect(extractClientIpFromHeaders(realIp)).toBe("102.88.34.12");

    expect(extractClientIpFromHeaders(new Headers())).toBe("unknown");
  });

  it("detects populated honeypot strings while allowing blank values", () => {
    expect(isHoneypotTriggered("")).toBe(false);
    expect(isHoneypotTriggered("   ")).toBe(false);
    expect(isHoneypotTriggered(null)).toBe(false);
    expect(isHoneypotTriggered(undefined)).toBe(false);
    expect(isHoneypotTriggered("https://spam-bot.example")).toBe(true);
  });
});
