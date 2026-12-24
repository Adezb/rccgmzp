import { describe, expect, it, vi } from "vitest";
import {
  buildContactNotificationPayload,
  buildPrayerNotificationPayload,
  escapeHtml,
} from "@/lib/email/format";
import {
  contactMessageFormSchema,
  prayerRequestFormSchema,
} from "@/lib/validators/pastoral";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-real-ip": "198.51.100.10" }),
}));

describe("prayerRequestFormSchema (confidentiality & anonymity)", () => {
  it("accepts named optional fields when anonymous is unchecked", () => {
    const parsed = prayerRequestFormSchema.safeParse({
      is_anonymous: false,
      requester_name: "Sister Deborah Adewale",
      requester_email: "deborah@example.com",
      requester_phone: "+2348023456789",
      request_body:
        "Please agree with me in prayer for divine direction and peace in my family.",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.is_anonymous).toBe(false);
      expect(parsed.data.requester_name).toBe("Sister Deborah Adewale");
      expect(parsed.data.requester_email).toBe("deborah@example.com");
      expect(parsed.data.requester_phone).toBe("+2348023456789");
    }
  });

  it("strips requester_name, requester_email, and requester_phone to null when is_anonymous is true", () => {
    const parsed = prayerRequestFormSchema.safeParse({
      is_anonymous: true,
      requester_name: "Should Be Stripped",
      requester_email: "strip@example.com",
      requester_phone: "+2348011111111",
      request_body:
        "Pray for strength, healing, and spiritual renewal during this season.",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.is_anonymous).toBe(true);
      expect(parsed.data.requester_name).toBeNull();
      expect(parsed.data.requester_email).toBeNull();
      expect(parsed.data.requester_phone).toBeNull();
    }
  });

  it("rejects prayer requests shorter than 10 characters and malformed emails", () => {
    const tooShort = prayerRequestFormSchema.safeParse({
      is_anonymous: false,
      requester_name: "",
      requester_email: "",
      requester_phone: "",
      request_body: "Too short",
    });
    expect(tooShort.success).toBe(false);

    const badEmail = prayerRequestFormSchema.safeParse({
      is_anonymous: false,
      requester_name: "Brother Tunde",
      requester_email: "not-an-email",
      requester_phone: "",
      request_body: "Pray for my academic exams next week at the university.",
    });
    expect(badEmail.success).toBe(false);
  });
});

describe("contactMessageFormSchema", () => {
  it("normalizes blank optional sender_phone to null and trims required fields", () => {
    const parsed = contactMessageFormSchema.safeParse({
      sender_name: "  Chidi Okonkwo  ",
      sender_email: "chidi@example.com",
      sender_phone: "   ",
      subject: "Joining the Technical/Media Team",
      message_body:
        "Hello Pastorate, I recently relocated to Gbagada and would love to join the media team.",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.sender_name).toBe("Chidi Okonkwo");
      expect(parsed.data.sender_phone).toBeNull();
    }
  });

  it("rejects invalid sender email and short message body", () => {
    const parsed = contactMessageFormSchema.safeParse({
      sender_name: "Chidi",
      sender_email: "bad-email",
      sender_phone: "",
      subject: "Visit",
      message_body: "Hi",
    });

    expect(parsed.success).toBe(false);
  });
});

describe("Resend email formatting & XSS escaping helpers", () => {
  it("escapes unsafe HTML characters cleanly", () => {
    expect(escapeHtml(`<script>alert("x'&")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&#39;&amp;&quot;)&lt;/script&gt;"
    );
  });

  it("masks anonymous requester identity and escapes HTML in prayer notification payload", () => {
    const payload = buildPrayerNotificationPayload({
      requester_name: "Private Person",
      requester_email: "private@example.com",
      requester_phone: "+2348000000000",
      is_anonymous: true,
      request_body: "Pray for protection <script>alert(1)</script>",
    });

    expect(payload.subject).toContain("Anonymous");
    expect(payload.html).toContain("Anonymous Member");
    expect(payload.html).not.toContain("Private Person");
    expect(payload.html).not.toContain("<script>");
    expect(payload.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(payload.html).toContain("NDPR Protected");
  });

  it("builds contact notification payload with replyTo and escaped markup", () => {
    const payload = buildContactNotificationPayload({
      sender_name: 'Oluwatobi "Tobi"',
      sender_email: "tobi@example.com",
      sender_phone: null,
      subject: "Inquiry <Important>",
      message_body: "Blessings to the parish & leadership.",
    });

    expect(payload.replyTo).toBe("tobi@example.com");
    expect(payload.subject).toBe("[Parish Contact] Inquiry <Important>");
    expect(payload.html).toContain("&quot;Tobi&quot;");
    expect(payload.html).toContain("Inquiry &lt;Important&gt;");
    expect(payload.html).toContain("Blessings to the parish &amp; leadership.");
  });
});

describe("enforcePublicRateLimit fail-closed production guard", () => {
  it("fails closed in production when RATE_LIMIT_SALT is missing or placeholder, while skipping cleanly in non-production", async () => {
    const { enforcePublicRateLimit } = await import(
      "@/lib/security/rate-limit"
    );
    const mutableEnv = process.env as Record<string, string | undefined>;
    const prevNodeEnv = mutableEnv.NODE_ENV;
    const prevSalt = mutableEnv.RATE_LIMIT_SALT;
    const prevSupaUrl = mutableEnv.NEXT_PUBLIC_SUPABASE_URL;
    const prevSupaAnon = mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      mutableEnv.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
      mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-test-key";

      // Production + missing salt -> fail closed
      mutableEnv.NODE_ENV = "production";
      delete mutableEnv.RATE_LIMIT_SALT;
      expect(await enforcePublicRateLimit("first_timer", 12, 900)).toEqual({
        allowed: false,
        skipped: false,
        misconfigured: true,
      });

      // Production + placeholder salt -> fail closed
      mutableEnv.RATE_LIMIT_SALT = "your-random-rate-limit-salt-placeholder";
      expect(await enforcePublicRateLimit("first_timer", 12, 900)).toEqual({
        allowed: false,
        skipped: false,
        misconfigured: true,
      });

      // Non-production + missing salt -> preserves graceful test/dev skip
      mutableEnv.NODE_ENV = "test";
      delete mutableEnv.RATE_LIMIT_SALT;
      expect(await enforcePublicRateLimit("first_timer", 12, 900)).toEqual({
        allowed: true,
        skipped: true,
      });
    } finally {
      errorSpy.mockRestore();
      if (prevNodeEnv === undefined) {
        delete mutableEnv.NODE_ENV;
      } else {
        mutableEnv.NODE_ENV = prevNodeEnv;
      }
      if (prevSalt === undefined) {
        delete mutableEnv.RATE_LIMIT_SALT;
      } else {
        mutableEnv.RATE_LIMIT_SALT = prevSalt;
      }
      if (prevSupaUrl === undefined) {
        delete mutableEnv.NEXT_PUBLIC_SUPABASE_URL;
      } else {
        mutableEnv.NEXT_PUBLIC_SUPABASE_URL = prevSupaUrl;
      }
      if (prevSupaAnon === undefined) {
        delete mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      } else {
        mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevSupaAnon;
      }
    }
  });
});

describe("Resend notification timeout & exception safety (prayer + contact)", () => {
  it("catches payload-building exceptions and timeouts in sendPrayerNotificationEmail and sendContactNotificationEmail without rejecting", async () => {
    const {
      RESEND_REQUEST_TIMEOUT_MS,
      sendContactNotificationEmail,
      sendPrayerNotificationEmail,
    } = await import("@/lib/email/resend");
    const mutableEnv = process.env as Record<string, string | undefined>;
    const prevKey = mutableEnv.RESEND_API_KEY;
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      mutableEnv.RESEND_API_KEY = "re_test_valid_key_12345";

      const throwingPrayer = {
        requester_name: "Test",
        requester_email: "test@example.com",
        requester_phone: null,
        is_anonymous: false,
        get request_body(): string {
          throw new Error("Prayer payload build failure");
        },
      };
      await expect(sendPrayerNotificationEmail(throwingPrayer)).resolves.toEqual(
        {
          sent: false,
          error: "Prayer payload build failure",
        }
      );

      const throwingContact = {
        sender_name: "Test",
        sender_email: "test@example.com",
        sender_phone: null,
        subject: "Subject",
        get message_body(): string {
          throw new Error("Contact payload build failure");
        },
      };
      await expect(
        sendContactNotificationEmail(throwingContact)
      ).resolves.toEqual({
        sent: false,
        error: "Contact payload build failure",
      });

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

      const prayerPromise = sendPrayerNotificationEmail({
        requester_name: "Sister Grace",
        requester_email: "grace@example.com",
        requester_phone: null,
        is_anonymous: false,
        request_body: "Please pray for strength and peace for my household.",
      });
      await vi.advanceTimersByTimeAsync(RESEND_REQUEST_TIMEOUT_MS + 50);
      await expect(prayerPromise).resolves.toEqual({
        sent: false,
        error: "Aborted",
      });

      const contactPromise = sendContactNotificationEmail({
        sender_name: "Brother Segun",
        sender_email: "segun@example.com",
        sender_phone: null,
        subject: "Service times",
        message_body: "I would like to know more about Sunday School hours.",
      });
      await vi.advanceTimersByTimeAsync(RESEND_REQUEST_TIMEOUT_MS + 50);
      await expect(contactPromise).resolves.toEqual({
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

  it("keeps submitPrayerRequestAction and submitContactMessageAction successful when Resend times out after DB insert", async () => {
    const rateLimitMod = await import("@/lib/security/rate-limit");
    const supabasePubMod = await import("@/lib/supabase/public");
    const { submitPrayerRequestAction } = await import(
      "@/app/(public)/prayer-request/actions"
    );
    const { submitContactMessageAction } = await import(
      "@/app/(public)/contact/actions"
    );
    const { RESEND_REQUEST_TIMEOUT_MS } = await import("@/lib/email/resend");

    const mutableEnv = process.env as Record<string, string | undefined>;
    const prevKey = mutableEnv.RESEND_API_KEY;
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const rateSpy = vi
      .spyOn(rateLimitMod, "enforcePublicRateLimit")
      .mockResolvedValue({ allowed: true, skipped: false });
    const insertMock = vi.fn().mockResolvedValue({ error: null });
    const pubClientSpy = vi
      .spyOn(supabasePubMod, "createSupabasePublicClient")
      .mockReturnValue({
        from: () => ({ insert: insertMock }),
      } as unknown as ReturnType<
        typeof supabasePubMod.createSupabasePublicClient
      >);

    try {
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

      const prayerFd = new FormData();
      prayerFd.set("requester_name", "Sister Grace");
      prayerFd.set("requester_email", "grace@example.com");
      prayerFd.set(
        "request_body",
        "Please pray for wisdom and open doors in my new role."
      );
      const prayerPromise = submitPrayerRequestAction(
        { status: "idle", submissionCount: 0 },
        prayerFd
      );
      await vi.advanceTimersByTimeAsync(RESEND_REQUEST_TIMEOUT_MS + 50);
      const prayerResult = await prayerPromise;
      expect(prayerResult.status).toBe("success");

      const contactFd = new FormData();
      contactFd.set("sender_name", "Brother Segun");
      contactFd.set("sender_email", "segun@example.com");
      contactFd.set("subject", "Inquiry about service times");
      contactFd.set(
        "message_body",
        "Good day Pastorate, what time does Workers Meeting begin on Sunday?"
      );
      const contactPromise = submitContactMessageAction(
        { status: "idle", submissionCount: 0 },
        contactFd
      );
      await vi.advanceTimersByTimeAsync(RESEND_REQUEST_TIMEOUT_MS + 50);
      const contactResult = await contactPromise;
      expect(contactResult.status).toBe("success");
      expect(insertMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      rateSpy.mockRestore();
      pubClientSpy.mockRestore();
      errSpy.mockRestore();
      if (prevKey === undefined) {
        delete mutableEnv.RESEND_API_KEY;
      } else {
        mutableEnv.RESEND_API_KEY = prevKey;
      }
    }
  });
});
