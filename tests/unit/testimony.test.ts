import { describe, expect, it, vi } from "vitest";
import { buildTestimonyNotificationPayload } from "@/lib/email/format";
import {
  pickSupportedAudioMimeType,
  resolveRecordedAudioMimeType,
} from "@/lib/media/audio-recorder";
import {
  extractClientIpFromHeaders,
  hashClientIp,
  isHoneypotTriggered,
} from "@/lib/security/rate-limit-helpers";
import {
  TESTIMONY_CATEGORIES,
  testimonyFormSchema,
} from "@/lib/validators/testimony";
import {
  AUDIO_STORAGE_PATH_REGEX,
  audioTestimonySignSchema,
  formatAudioDuration,
  isAudioMimeCompatibleWithPath,
  normalizeAudioMimeType,
  pulpitSummarySchema,
  TESTIMONY_AUDIO_MAX_BYTES,
} from "@/lib/validators/testimony-audio";

vi.mock("server-only", () => ({}));

const BASE_VALID_TESTIMONY = {
  author_name: "Brother Samuel Okafor",
  author_email: "samuel@example.com",
  author_phone: "+2348012345678",
  category: TESTIMONY_CATEGORIES[0],
  title: "Complete Healing After Surgery",
  body: "I want to thank the Almighty God for successful surgery and rapid recovery without complications.",
  submission_type: "written" as const,
  audio_storage_path: null,
  audio_mime_type: null,
  audio_duration_seconds: null,
  audio_size_bytes: null,
  is_anonymous: false,
  consent_read_in_service: true,
  consent_publish_online: true,
  audio_public_consent: false,
};

const VALID_UUID_PATH = "audio/123e4567-e89b-12d3-a456-426614174000.webm";
const VALID_M4A_PATH = "audio/123e4567-e89b-12d3-a456-426614174000.m4a";
const VALID_MP4_PATH = "audio/123e4567-e89b-12d3-a456-426614174000.mp4";

describe("testimonyFormSchema (written, audio & both)", () => {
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
      expect(
        parsed.error.flatten().fieldErrors.consent_read_in_service?.[0]
      ).toContain("at least one permission");
    }
  });

  it("rejects categories outside the schema CHECK constraint", () => {
    const parsed = testimonyFormSchema.safeParse({
      ...BASE_VALID_TESTIMONY,
      category: "Other Category",
    });

    expect(parsed.success).toBe(false);
  });

  it("accepts pure audio testimony with null body and optional public voice consent", () => {
    const parsed = testimonyFormSchema.safeParse({
      ...BASE_VALID_TESTIMONY,
      submission_type: "audio",
      body: null,
      audio_storage_path: VALID_UUID_PATH,
      audio_mime_type: "audio/webm;codecs=opus",
      audio_duration_seconds: 95,
      audio_size_bytes: 512_000,
      audio_public_consent: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.submission_type).toBe("audio");
      expect(parsed.data.body).toBeNull();
      expect(parsed.data.audio_mime_type).toBe("audio/webm");
      expect(parsed.data.audio_public_consent).toBe(true);
    }
  });

  it("accepts voice + short note ('both') without requiring 20 characters", () => {
    const parsed = testimonyFormSchema.safeParse({
      ...BASE_VALID_TESTIMONY,
      submission_type: "both",
      body: "Thank You Jesus!",
      audio_storage_path: VALID_M4A_PATH,
      audio_mime_type: "audio/mp4",
      audio_duration_seconds: 42,
      audio_size_bytes: 250_000,
      audio_public_consent: false,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.submission_type).toBe("both");
      expect(parsed.data.body).toBe("Thank You Jesus!");
    }
  });

  it("rejects audio_public_consent = true when consent_publish_online is false", () => {
    const parsed = testimonyFormSchema.safeParse({
      ...BASE_VALID_TESTIMONY,
      submission_type: "audio",
      body: null,
      audio_storage_path: VALID_UUID_PATH,
      audio_mime_type: "audio/webm",
      audio_duration_seconds: 30,
      audio_size_bytes: 100_000,
      consent_read_in_service: true,
      consent_publish_online: false,
      audio_public_consent: true,
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(
        parsed.error.flatten().fieldErrors.audio_public_consent?.[0]
      ).toContain("Allow publishing");
    }
  });

  it("rejects invalid duration, oversized audio, mismatched extension, and written body < 20 chars", () => {
    expect(
      testimonyFormSchema.safeParse({
        ...BASE_VALID_TESTIMONY,
        body: "Too short",
      }).success
    ).toBe(false);

    expect(
      testimonyFormSchema.safeParse({
        ...BASE_VALID_TESTIMONY,
        submission_type: "audio",
        body: null,
        audio_storage_path: VALID_UUID_PATH,
        audio_mime_type: "audio/webm",
        audio_duration_seconds: 186,
        audio_size_bytes: 100_000,
      }).success
    ).toBe(false);

    expect(
      testimonyFormSchema.safeParse({
        ...BASE_VALID_TESTIMONY,
        submission_type: "audio",
        body: null,
        audio_storage_path: VALID_UUID_PATH,
        audio_mime_type: "audio/webm",
        audio_duration_seconds: 60,
        audio_size_bytes: TESTIMONY_AUDIO_MAX_BYTES + 1,
      }).success
    ).toBe(false);

    expect(
      testimonyFormSchema.safeParse({
        ...BASE_VALID_TESTIMONY,
        submission_type: "audio",
        body: null,
        audio_storage_path: VALID_UUID_PATH, // .webm
        audio_mime_type: "audio/mpeg", // expects .mp3
        audio_duration_seconds: 60,
        audio_size_bytes: 100_000,
      }).success
    ).toBe(false);
  });
});

describe("audio MIME normalization, codec selection & path validators", () => {
  it("strips codec suffixes, normalizes aliases, and falls back to filename extension", () => {
    expect(normalizeAudioMimeType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(normalizeAudioMimeType("audio/mp4;codecs=mp4a.40.2")).toBe(
      "audio/mp4"
    );
    expect(normalizeAudioMimeType("video/mp4")).toBe("audio/mp4");
    expect(normalizeAudioMimeType("audio/mp3")).toBe("audio/mpeg");
    expect(normalizeAudioMimeType("audio/x-m4a")).toBe("audio/mp4");
    expect(normalizeAudioMimeType("audio/x-wav")).toBe("audio/wav");
    expect(normalizeAudioMimeType("audio/wave")).toBe("audio/wav");
    expect(normalizeAudioMimeType("", "voice.m4a")).toBe("audio/mp4");
    expect(normalizeAudioMimeType("", "voice.mp3")).toBe("audio/mpeg");
    expect(normalizeAudioMimeType("image/png")).toBeNull();
    expect(normalizeAudioMimeType("text/plain", "script.txt")).toBeNull();
    expect(normalizeAudioMimeType("constructor")).toBeNull();
    expect(normalizeAudioMimeType("__proto__")).toBeNull();
    expect(normalizeAudioMimeType("toString")).toBeNull();
    expect(
      audioTestimonySignSchema.safeParse({
        contentType: "constructor",
        sizeBytes: 1024,
        durationSeconds: 10,
      }).success
    ).toBe(false);
    expect(
      audioTestimonySignSchema.safeParse({
        contentType: "__proto__",
        sizeBytes: 1024,
        durationSeconds: 10,
      }).success
    ).toBe(false);
    expect(
      testimonyFormSchema.safeParse({
        ...BASE_VALID_TESTIMONY,
        submission_type: "audio",
        body: null,
        audio_storage_path: VALID_UUID_PATH,
        audio_mime_type: "__proto__",
        audio_duration_seconds: 30,
        audio_size_bytes: 1024,
      }).success
    ).toBe(false);
  });

  it("handles iOS Safari empty blob.type, video/mp4, and video/webm fallback in resolveRecordedAudioMimeType", () => {
    expect(resolveRecordedAudioMimeType("", "audio/mp4;codecs=mp4a.40.2")).toBe(
      "audio/mp4"
    );
    expect(resolveRecordedAudioMimeType("video/mp4", "audio/mp4")).toBe(
      "audio/mp4"
    );
    expect(resolveRecordedAudioMimeType("video/mp4;codecs=avc1", null)).toBe(
      "audio/mp4"
    );
    expect(resolveRecordedAudioMimeType("video/webm", "audio/webm")).toBe(
      "audio/webm"
    );
    expect(resolveRecordedAudioMimeType("video/webm;codecs=opus", null)).toBe(
      "audio/webm"
    );
    expect(
      resolveRecordedAudioMimeType("audio/webm;codecs=opus", "audio/mp4")
    ).toBe("audio/webm");
    expect(resolveRecordedAudioMimeType("", "audio/ogg;codecs=opus")).toBe(
      "audio/ogg"
    );
  });

  it("accepts both .m4a and .mp4 for audio/mp4 and rejects traversal/uppercase paths", () => {
    expect(AUDIO_STORAGE_PATH_REGEX.test(VALID_UUID_PATH)).toBe(true);
    expect(AUDIO_STORAGE_PATH_REGEX.test(VALID_M4A_PATH)).toBe(true);
    expect(AUDIO_STORAGE_PATH_REGEX.test(VALID_MP4_PATH)).toBe(true);
    expect(
      AUDIO_STORAGE_PATH_REGEX.test(
        "audio/../123e4567-e89b-12d3-a456-426614174000.mp3"
      )
    ).toBe(false);
    expect(
      AUDIO_STORAGE_PATH_REGEX.test(
        "pending/123e4567-e89b-12d3-a456-426614174000.mp3"
      )
    ).toBe(false);
    expect(
      AUDIO_STORAGE_PATH_REGEX.test(
        "audio/123E4567-E89B-12D3-A456-426614174000.mp3"
      )
    ).toBe(false);

    expect(isAudioMimeCompatibleWithPath("audio/mp4", VALID_M4A_PATH)).toBe(true);
    expect(isAudioMimeCompatibleWithPath("audio/mp4", VALID_MP4_PATH)).toBe(true);
    expect(isAudioMimeCompatibleWithPath("audio/mpeg", VALID_M4A_PATH)).toBe(
      false
    );
  });

  it("selects optimal codec across Chrome, Safari, Firefox, and unsupported browsers", () => {
    expect(
      pickSupportedAudioMimeType((m) => m === "audio/webm;codecs=opus")
        ?.normalizedMime
    ).toBe("audio/webm");
    expect(
      pickSupportedAudioMimeType((m) => m === "audio/mp4;codecs=mp4a.40.2")
        ?.normalizedMime
    ).toBe("audio/mp4");
    expect(
      pickSupportedAudioMimeType((m) => m === "audio/ogg;codecs=opus")
        ?.normalizedMime
    ).toBe("audio/ogg");
    expect(pickSupportedAudioMimeType(() => false)).toBeNull();
  });

  it("validates audioTestimonySignSchema and pulpitSummarySchema", () => {
    const signOk = audioTestimonySignSchema.safeParse({
      contentType: "audio/webm;codecs=opus",
      sizeBytes: 204_800,
      durationSeconds: 180,
    });
    expect(signOk.success).toBe(true);
    if (signOk.success) {
      expect(signOk.data.normalizedMimeType).toBe("audio/webm");
      expect(signOk.data.extension).toBe(".webm");
    }

    expect(pulpitSummarySchema.parse("   ")).toBeNull();
    expect(pulpitSummarySchema.parse("  Praise God!  ")).toBe("Praise God!");
    expect(pulpitSummarySchema.safeParse("a".repeat(1501)).success).toBe(false);
    expect(formatAudioDuration(125)).toBe("02:05");
  });
});

describe("Testimony Resend pastoral alert payload & timeout safety", () => {
  it("highlights audio metadata, escapes HTML, and omits signed audio URLs", () => {
    const payload = buildTestimonyNotificationPayload({
      author_name: 'Sister "Grace" <Test>',
      author_email: "grace@example.com",
      author_phone: "+2348012345678",
      category: "Healing",
      title: "Healed <script>alert(1)</script>",
      body: null,
      submission_type: "audio",
      audio_duration_seconds: 125,
      audio_public_consent: false,
      is_anonymous: true,
      consent_read_in_service: true,
      consent_publish_online: true,
    });

    expect(payload.subject).toContain("[AUDIO TESTIMONY]");
    expect(payload.html).toContain("02:05");
    expect(payload.html).toContain("Private to pastors (not for public playback)");
    expect(payload.html).not.toContain("Pulpit Only");
    expect(payload.text).toContain("Private to pastors (not for public playback)");
    expect(payload.text).not.toContain("Pulpit Only");
    expect(payload.html).not.toContain("<script>");
    expect(payload.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(payload.html).not.toContain("object/sign/");
    expect(payload.text).toContain("https://rccgmzp.com/admin/testimonies");
  });

  it("never rejects when Resend times out in sendTestimonyNotificationEmail", async () => {
    const { sendTestimonyNotificationEmail, TESTIMONY_RESEND_TIMEOUT_MS } =
      await import("@/lib/email/resend");
    const mutableEnv = process.env as Record<string, string | undefined>;
    const prevKey = mutableEnv.RESEND_API_KEY;
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      expect(TESTIMONY_RESEND_TIMEOUT_MS).toBe(8000);
      mutableEnv.RESEND_API_KEY = "re_test_valid_key_12345";
      vi.useFakeTimers();
      vi.stubGlobal(
        "fetch",
        vi.fn(
          (_input: unknown, init?: RequestInit) =>
            new Promise((_resolve, reject) => {
              init?.signal?.addEventListener("abort", () => {
                const abortErr = new Error("Aborted");
                abortErr.name = "AbortError";
                reject(abortErr);
              });
            })
        )
      );

      const promise = sendTestimonyNotificationEmail({
        author_name: "Sister Grace",
        author_email: "grace@example.com",
        author_phone: null,
        category: "Thanksgiving",
        title: "Test Timeout Alert",
        body: null,
        submission_type: "audio",
        audio_duration_seconds: 45,
        audio_public_consent: true,
        is_anonymous: false,
        consent_read_in_service: true,
        consent_publish_online: true,
      });

      await vi.advanceTimersByTimeAsync(TESTIMONY_RESEND_TIMEOUT_MS + 50);
      await expect(promise).resolves.toEqual({
        sent: false,
        error: "Aborted",
      });
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      errSpy.mockRestore();
      if (prevKey === undefined) {
        delete mutableEnv.RESEND_API_KEY;
      } else {
        mutableEnv.RESEND_API_KEY = prevKey;
      }
    }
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
