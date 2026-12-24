import { afterEach, describe, expect, it, vi } from "vitest";
import { findMatchingPaperCard } from "@/components/admin/PaperCardModal";
import {
  buildFirstTimerPastorAlertPayload,
  buildFirstTimerWelcomeEmailPayload,
} from "@/lib/email/format";
import {
  RESEND_REQUEST_TIMEOUT_MS,
  sendFirstTimerPastorAlertEmail,
  sendFirstTimerWelcomeEmail,
} from "@/lib/email/resend";
import {
  buildNigeriaWhatsAppUrl,
  buildTelHref,
  normalizeNigeriaPhoneForWhatsApp,
} from "@/lib/pastoral/whatsapp";
import { resolveQrOverlayTarget } from "@/lib/projection/channel";
import {
  getMaxDaysForMonth,
  isValidMonthDay,
  paperCardFirstTimerSchema,
  publicFirstTimerSchema,
} from "@/lib/validators/first-timer";

const mockEnforcePublicRateLimit = vi.fn();
const mockInsert = vi.fn();
const mockServerSelectMaybeSingle = vi.fn();
const mockServerUpdate = vi.fn();
const mockServerUpdateSelect = vi.fn();
const mockServerDeleteSelect = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));
vi.mock("@/lib/auth/admin", () => ({
  requireActiveAdmin: async () => ({
    id: "admin-1111-1111-4111-8111-111111111111",
    email: "admin@rccgmzp.com",
    full_name: "Test Admin",
    role: "super_admin",
    is_active: true,
  }),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  enforcePublicRateLimit: (...args: unknown[]) =>
    mockEnforcePublicRateLimit(...args),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      insert: (...args: unknown[]) => mockInsert(...args),
    }),
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => mockServerSelectMaybeSingle(),
        }),
      }),
      update: (payload: unknown) => {
        mockServerUpdate(payload);
        return {
          eq: () => ({
            select: () => mockServerUpdateSelect(),
          }),
        };
      },
      delete: () => ({
        eq: () => ({
          select: () => mockServerDeleteSelect(),
        }),
      }),
    }),
  }),
}));

const ORIGINAL_RESEND_KEY = process.env.RESEND_API_KEY;

describe("First-timer calendar birthday & Zod validation", () => {
  it("computes month day limits and validates calendar month/day pairs including Feb 29", () => {
    expect(getMaxDaysForMonth(2)).toBe(29);
    expect(getMaxDaysForMonth(4)).toBe(30);
    expect(getMaxDaysForMonth(6)).toBe(30);
    expect(getMaxDaysForMonth(9)).toBe(30);
    expect(getMaxDaysForMonth(11)).toBe(30);
    expect(getMaxDaysForMonth(1)).toBe(31);
    expect(getMaxDaysForMonth(null)).toBe(31);

    expect(isValidMonthDay(2, 29)).toBe(true);
    expect(isValidMonthDay(2, 30)).toBe(false);
    expect(isValidMonthDay(4, 31)).toBe(false);
    expect(isValidMonthDay(12, 31)).toBe(true);
  });

  it("accepts the 3 required fields and normalizes empty optional fields to null", () => {
    const parsed = publicFirstTimerSchema.safeParse({
      visit_type: "first_timer",
      full_name: "  Chidinma Okafor  ",
      phone: "0803 123 4567",
      title: "",
      email: "",
      birth_month: "",
      birth_day: "",
      age_group: "",
      marital_status: "",
      occupation: "",
      home_address: "",
      nearest_bus_stop: "",
      time_available_at_home: "",
      needs_counseling: false,
      is_born_again: "",
      born_again_when: "Should be stripped",
      born_again_where: "Should be stripped",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.full_name).toBe("Chidinma Okafor");
      expect(parsed.data.email).toBeNull();
      expect(parsed.data.birth_month).toBeNull();
      expect(parsed.data.birth_day).toBeNull();
      expect(parsed.data.is_born_again).toBeNull();
      expect(parsed.data.born_again_when).toBeNull();
      expect(parsed.data.born_again_where).toBeNull();
    }
  });

  it("retains born_again_when & born_again_where when is_born_again is true and validates full physical card", () => {
    const parsed = publicFirstTimerSchema.safeParse({
      visit_type: "both",
      title: "Mr.",
      full_name: "Tunde Bakare",
      phone: "+2348095551234",
      email: "tunde@example.com",
      birth_month: "2",
      birth_day: "29",
      age_group: "21_30",
      marital_status: "single",
      occupation: "Product Designer",
      home_address: "12 Diya Street, Gbagada",
      nearest_bus_stop: "Ifako",
      time_available_at_home: "Saturdays 11 AM",
      needs_counseling: true,
      is_born_again: "yes",
      born_again_when: "Today",
      born_again_where: "RCCG Mount Zion Parish",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.birth_month).toBe(2);
      expect(parsed.data.birth_day).toBe(29);
      expect(parsed.data.is_born_again).toBe(true);
      expect(parsed.data.born_again_when).toBe("Today");
      expect(parsed.data.born_again_where).toBe("RCCG Mount Zion Parish");
    }
  });

  it("rejects unpaired birthday parts, Feb 30, Apr 31, short phones, and invalid paper card dates", () => {
    const feb30 = publicFirstTimerSchema.safeParse({
      visit_type: "first_timer",
      full_name: "Test User",
      phone: "08031234567",
      birth_month: "2",
      birth_day: "30",
    });
    expect(feb30.success).toBe(false);

    const apr31 = publicFirstTimerSchema.safeParse({
      visit_type: "first_timer",
      full_name: "Test User",
      phone: "08031234567",
      birth_month: "4",
      birth_day: "31",
    });
    expect(apr31.success).toBe(false);

    const unpairedMonth = publicFirstTimerSchema.safeParse({
      visit_type: "first_timer",
      full_name: "Test User",
      phone: "08031234567",
      birth_month: "5",
      birth_day: "",
    });
    expect(unpairedMonth.success).toBe(false);

    const shortPhone = publicFirstTimerSchema.safeParse({
      visit_type: "first_timer",
      full_name: "Test User",
      phone: "12345",
    });
    expect(shortPhone.success).toBe(false);

    const badPaperDate = paperCardFirstTimerSchema.safeParse({
      visit_type: "new_convert",
      visit_date: "2026-02-30",
      full_name: "Paper Guest",
      phone: "08031234567",
      needs_counseling: false,
      send_welcome_email: false,
    });
    expect(badPaperDate.success).toBe(false);
  });
});

describe("Nigerian phone normalization, WhatsApp follow-up URLs & tel links", () => {
  it("normalizes Nigerian local, missing-zero, +2340 typo, and international numbers cleanly", () => {
    expect(normalizeNigeriaPhoneForWhatsApp("0803 123 4567")).toBe(
      "2348031234567"
    );
    expect(normalizeNigeriaPhoneForWhatsApp("0901-555-8899")).toBe(
      "2349015558899"
    );
    expect(normalizeNigeriaPhoneForWhatsApp("0706 111 2222")).toBe(
      "2347061112222"
    );
    expect(normalizeNigeriaPhoneForWhatsApp("0812 333 4444")).toBe(
      "2348123334444"
    );
    expect(normalizeNigeriaPhoneForWhatsApp("0916 777 8888")).toBe(
      "2349167778888"
    );
    expect(normalizeNigeriaPhoneForWhatsApp("+234 0803 123 4567")).toBe(
      "2348031234567"
    );
    expect(normalizeNigeriaPhoneForWhatsApp("8031234567")).toBe(
      "2348031234567"
    );
    expect(normalizeNigeriaPhoneForWhatsApp("+44 7911 123456")).toBe(
      "447911123456"
    );
    expect(normalizeNigeriaPhoneForWhatsApp("00234 803 123 4567")).toBe(
      "2348031234567"
    );

    expect(normalizeNigeriaPhoneForWhatsApp("12345")).toBeNull();
    expect(normalizeNigeriaPhoneForWhatsApp("not-a-phone")).toBeNull();
    expect(normalizeNigeriaPhoneForWhatsApp("")).toBeNull();
  });

  it("builds distinct WhatsApp welcome URLs for First-Timer vs New Convert and safe tel: links", () => {
    const firstTimerUrl = buildNigeriaWhatsAppUrl({
      fullName: "Adaobi Eze",
      title: "Miss",
      phone: "08031234567",
      visitType: "first_timer",
    });
    expect(firstTimerUrl).toMatch(/^https:\/\/wa\.me\/2348031234567\?text=/);
    const decodedFt = decodeURIComponent(firstTimerUrl!.split("?text=")[1]!);
    expect(decodedFt).toContain("Miss Adaobi Eze");
    expect(decodedFt).toContain("Thank you for worshipping with us");

    const convertUrl = buildNigeriaWhatsAppUrl({
      fullName: "Ibrahim Musa",
      title: "Other",
      phone: "+234 0905 000 1111",
      visitType: "new_convert",
    });
    expect(convertUrl).toMatch(/^https:\/\/wa\.me\/2349050001111\?text=/);
    const decodedNc = decodeURIComponent(convertUrl!.split("?text=")[1]!);
    expect(decodedNc).not.toContain("Other Ibrahim Musa");
    expect(decodedNc).toContain("decision to follow Jesus Christ");

    expect(buildTelHref("+234 803-123-4567")).toBe("tel:+2348031234567");
    expect(buildTelHref("abc")).toBeNull();
  });
});

describe("Resend welcome & pastor alert formatting + OBS Welcome QR target", () => {
  it("escapes HTML in visitor welcome and pastoral alert emails and adds urgency tags", () => {
    const welcome = buildFirstTimerWelcomeEmailPayload({
      title: "Mr.",
      full_name: 'Chidi <script>alert("x")</script>',
      visit_type: "both",
      needs_counseling: true,
    });
    expect(welcome.subject).toBe(
      "You are welcome in Jesus Name — RCCG Mount Zion Parish"
    );
    expect(welcome.text).toContain("First Sundays: Monthly Thanksgiving Service");
    expect(welcome.html).toContain(
      "<li><strong>First Sundays:</strong> Monthly Thanksgiving Service</li>"
    );
    expect(welcome.html).toContain("Regular Sundays:");
    expect(welcome.html).toContain("Tuesdays (Wisdom Class):");
    expect(welcome.html).toContain("Thursdays (PPP):");
    expect(welcome.html).not.toContain("<script>");
    expect(welcome.html).toContain("&lt;script&gt;");
    expect(welcome.html).toContain("https://rccgmzp.com/hymns");
    expect(welcome.html).toContain(
      "https://rccgmzp.com/sermons?segment=daily-devotionals"
    );

    const alert = buildFirstTimerPastorAlertPayload({
      visit_type: "new_convert",
      visit_date: "2026-12-23",
      title: "Mrs.",
      full_name: "Ngozi <b>Test</b>",
      phone: "08031234567",
      email: "ngozi@example.com",
      birth_month: 5,
      birth_day: 14,
      age_group: "above_30",
      marital_status: "married",
      occupation: "Nurse",
      home_address: "10 Brown St & Road",
      nearest_bus_stop: "Ifako",
      time_available_at_home: "Evenings",
      needs_counseling: true,
      is_born_again: true,
      born_again_when: "Today",
      born_again_where: "Mount Zion",
      entry_source: "web_qr",
    });

    expect(alert.subject).toContain("[NEEDS COUNSELING]");
    expect(alert.subject).toContain("[NEW CONVERT]");
    expect(alert.html).toContain("&lt;b&gt;Test&lt;/b&gt;");
    expect(alert.html).toContain("10 Brown St &amp; Road");
    expect(alert.html).toContain("https://rccgmzp.com/admin/first-timers");
  });

  it("resolves OBS Welcome QR overlay metadata and hides it in blank mode", () => {
    expect(
      resolveQrOverlayTarget({
        qrOverlay: "welcome",
        mode: "fullscreen",
        activeHymnNumber: 12,
        siteUrl: "https://rccgmzp.com",
      })
    ).toEqual({
      url: "https://rccgmzp.com/welcome",
      caption: "Welcome! Scan to Connect",
      badge: "FIRST TIMERS",
      heading: "Welcome! Scan to Connect",
      subtitle: "Digital First-Timer & New Convert Card",
    });

    expect(
      resolveQrOverlayTarget({
        qrOverlay: "welcome",
        mode: "lower_third",
        activeHymnNumber: null,
        siteUrl: "https://rccgmzp.com/",
      })?.url
    ).toBe("https://rccgmzp.com/welcome");

    expect(
      resolveQrOverlayTarget({
        qrOverlay: "welcome",
        mode: "blank",
        activeHymnNumber: null,
      })
    ).toBeNull();
  });
});

describe("Resend bounded timeout & submitFirstTimerAction emailSent accuracy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    if (ORIGINAL_RESEND_KEY === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = ORIGINAL_RESEND_KEY;
    }
  });

  function buildValidFormData(email = "visitor@example.com"): FormData {
    const fd = new FormData();
    fd.set("visit_type", "first_timer");
    fd.set("full_name", "Chinedu Okafor");
    fd.set("phone", "0803 123 4567");
    if (email) {
      fd.set("email", email);
    }
    return fd;
  }

  it("aborts hanging Resend fetch cleanly via AbortController and succeeds when within timeout", async () => {
    expect(RESEND_REQUEST_TIMEOUT_MS).toBeGreaterThanOrEqual(1000);
    process.env.RESEND_API_KEY = "re_test_valid_key_12345";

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

    const timedOut = await sendFirstTimerWelcomeEmail(
      {
        email: "visitor@example.com",
        title: "Mr.",
        full_name: "Chinedu Okafor",
        visit_type: "first_timer",
        needs_counseling: false,
      },
      { timeoutMs: 25 }
    );
    expect(timedOut.sent).toBe(false);
    expect(timedOut.error).toBe("Aborted");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ id: "ok" }), { status: 200 }))
    );
    const ok = await sendFirstTimerWelcomeEmail(
      {
        email: "visitor@example.com",
        title: "Mr.",
        full_name: "Chinedu Okafor",
        visit_type: "first_timer",
        needs_counseling: false,
      },
      { timeoutMs: 500 }
    );
    expect(ok).toEqual({ sent: true });
  });

  it("returns emailSent=false when Resend fails while keeping saved-card confirmation, and emailSent=true on 200 OK", async () => {
    const { submitFirstTimerAction } = await import(
      "@/app/(public)/welcome/actions"
    );
    process.env.RESEND_API_KEY = "re_test_valid_key_12345";
    mockEnforcePublicRateLimit.mockResolvedValue({
      allowed: true,
      skipped: false,
    });
    mockInsert.mockResolvedValue({ error: null });

    // Failure from provider still saves card and reports emailSent: false
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Internal Error", { status: 500 }))
    );
    const failedEmailResult = await submitFirstTimerAction(
      { status: "idle", submissionCount: 0 },
      buildValidFormData("visitor@example.com")
    );
    expect(failedEmailResult.status).toBe("success");
    expect(failedEmailResult.submittedName).toBe("Chinedu Okafor");
    expect(failedEmailResult.emailSent).toBe(false);

    // 200 OK from provider sets emailSent: true
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ id: "re_1" }), { status: 200 }))
    );
    const sentEmailResult = await submitFirstTimerAction(
      { status: "idle", submissionCount: 0 },
      buildValidFormData("visitor@example.com")
    );
    expect(sentEmailResult.status).toBe("success");
    expect(sentEmailResult.emailSent).toBe(true);

    // Omitting email sets emailSent: false
    const noEmailResult = await submitFirstTimerAction(
      { status: "idle", submissionCount: 0 },
      buildValidFormData("")
    );
    expect(noEmailResult.status).toBe("success");
    expect(noEmailResult.emailSent).toBe(false);

    // Rate-limit rejection blocks DB insert cleanly
    mockInsert.mockClear();
    mockEnforcePublicRateLimit.mockResolvedValue({
      allowed: false,
      skipped: false,
    });
    const throttledResult = await submitFirstTimerAction(
      { status: "idle", submissionCount: 0 },
      buildValidFormData("")
    );
    expect(throttledResult.status).toBe("error");
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("blocks submitFirstTimerAction in production when enforcePublicRateLimit returns skipped: true before insert or emails", async () => {
    const { submitFirstTimerAction } = await import(
      "@/app/(public)/welcome/actions"
    );
    const mutableEnv = process.env as Record<string, string | undefined>;
    const prevNodeEnv = mutableEnv.NODE_ENV;
    process.env.RESEND_API_KEY = "re_test_valid_key_12345";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    mockInsert.mockClear();
    mockInsert.mockResolvedValue({ error: null });
    mockEnforcePublicRateLimit.mockResolvedValue({
      allowed: true,
      skipped: true,
    });

    try {
      mutableEnv.NODE_ENV = "production";
      const prodSkipped = await submitFirstTimerAction(
        { status: "idle", submissionCount: 0 },
        buildValidFormData("visitor@example.com")
      );
      expect(prodSkipped.status).toBe("error");
      expect(prodSkipped.message).toContain("temporarily unavailable");
      expect(mockInsert).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();

      // Non-production keeps skipped rate limiter non-blocking for local/test ergonomics
      mutableEnv.NODE_ENV = "test";
      fetchSpy.mockResolvedValue(
        new Response(JSON.stringify({ id: "re_ok" }), { status: 200 })
      );
      const testSkipped = await submitFirstTimerAction(
        { status: "idle", submissionCount: 0 },
        buildValidFormData("visitor@example.com")
      );
      expect(testSkipped.status).toBe("success");
      expect(mockInsert).toHaveBeenCalledTimes(1);
    } finally {
      if (prevNodeEnv === undefined) {
        delete mutableEnv.NODE_ENV;
      } else {
        mutableEnv.NODE_ENV = prevNodeEnv;
      }
    }
  });

  it("aborts immediately-received Resend error responses when body reading hangs past timeout and preserves saved-card confirmation", async () => {
    const { submitFirstTimerAction } = await import(
      "@/app/(public)/welcome/actions"
    );
    process.env.RESEND_API_KEY = "re_test_valid_key_12345";
    mockEnforcePublicRateLimit.mockResolvedValue({
      allowed: true,
      skipped: false,
    });
    mockInsert.mockResolvedValue({ error: null });

    const createHangingErrorResponse = () => {
      let cancelCalled = false;
      const hangingStream = new ReadableStream({
        cancel() {
          cancelCalled = true;
        },
      });
      const res = new Response(hangingStream, {
        status: 502,
        statusText: "Bad Gateway",
      });
      return { res, wasCancelled: () => cancelCalled };
    };

    const directCase = createHangingErrorResponse();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => directCase.res)
    );

    const directResult = await sendFirstTimerWelcomeEmail(
      {
        email: "visitor@example.com",
        title: "Mr.",
        full_name: "Chinedu Okafor",
        visit_type: "first_timer",
        needs_counseling: false,
      },
      { timeoutMs: 30 }
    );
    expect(directResult.sent).toBe(false);
    expect(directResult.error).toBe("Aborted");
    expect(directCase.wasCancelled()).toBe(true);

    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => createHangingErrorResponse().res)
      );

      const actionPromise = submitFirstTimerAction(
        { status: "idle", submissionCount: 0 },
        buildValidFormData("visitor@example.com")
      );
      await vi.advanceTimersByTimeAsync(RESEND_REQUEST_TIMEOUT_MS + 50);
      const actionResult = await actionPromise;

      expect(actionResult.status).toBe("success");
      expect(actionResult.submittedName).toBe("Chinedu Okafor");
      expect(actionResult.emailSent).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Admin first-timers affected-row checks", () => {
  const validId = "22222222-2222-4222-8222-222222222222";

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("reports failure when 0 rows match update/delete (concurrent deletion or RLS block), succeeds atomically without pre-reading contacted_at, and preserves DB error handling", async () => {
    const {
      deleteFirstTimerAction,
      saveFirstTimerNotesAction,
      updateFirstTimerStatusAction,
    } = await import("@/app/admin/(dashboard)/first-timers/actions");

    // 1. Missing/deleted record -> 0 rows returned
    mockServerUpdateSelect.mockResolvedValue({ data: [], error: null });
    mockServerDeleteSelect.mockResolvedValue({ data: [], error: null });

    const statusZero = await updateFirstTimerStatusAction(validId, "contacted");
    expect(statusZero.ok).toBe(false);
    expect(statusZero.error).toMatch(/no longer exists|could not be updated/i);
    expect(mockServerSelectMaybeSingle).not.toHaveBeenCalled();
    expect(mockServerUpdate).toHaveBeenCalledWith({
      follow_up_status: "contacted",
      handled_by: "admin-1111-1111-4111-8111-111111111111",
    });

    const notesZero = await saveFirstTimerNotesAction(validId, "Updated note");
    expect(notesZero.ok).toBe(false);
    expect(notesZero.error).toMatch(/no longer exists|could not be updated/i);

    const deleteZero = await deleteFirstTimerAction(validId);
    expect(deleteZero.ok).toBe(false);
    expect(deleteZero.notFound).toBe(true);
    expect(deleteZero.error).toMatch(/no longer exists|could not be deleted/i);
    expect(mockRevalidatePath).not.toHaveBeenCalled();

    // 2. Database error propagates cleanly
    mockServerUpdateSelect.mockResolvedValue({
      data: null,
      error: { message: "permission denied" },
    });
    const notesErr = await saveFirstTimerNotesAction(validId, "Note");
    expect(notesErr).toEqual({ ok: false, error: "permission denied" });

    // 3. Matching row succeeds cleanly without a separate contacted_at pre-read
    mockServerUpdate.mockClear();
    mockServerUpdateSelect.mockResolvedValue({
      data: [{ id: validId }],
      error: null,
    });
    mockServerDeleteSelect.mockResolvedValue({
      data: [{ id: validId }],
      error: null,
    });

    expect(await updateFirstTimerStatusAction(validId, "contacted")).toEqual({
      ok: true,
    });
    expect(mockServerSelectMaybeSingle).not.toHaveBeenCalled();
    expect(mockServerUpdate).toHaveBeenCalledWith({
      follow_up_status: "contacted",
      handled_by: "admin-1111-1111-4111-8111-111111111111",
    });
    expect(await saveFirstTimerNotesAction(validId, "Note")).toEqual({
      ok: true,
    });
    expect(await deleteFirstTimerAction(validId)).toEqual({ ok: true });
    expect(mockRevalidatePath).toHaveBeenCalled();
  });

  it("catches payload-building exceptions in sendFirstTimerWelcomeEmail & sendFirstTimerPastorAlertEmail without rejecting, and matches refreshed paper cards", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const throwingInput = {
        email: "visitor@example.com",
        title: null,
        get full_name(): string {
          throw new Error("Simulated payload formatting error");
        },
        visit_type: "first_timer" as const,
        visit_date: "2026-12-24",
        birth_month: null,
        birth_day: null,
        age_group: null,
        marital_status: null,
        occupation: null,
        home_address: null,
        nearest_bus_stop: null,
        time_available_at_home: null,
        phone: "08031234567",
        needs_counseling: false,
        is_born_again: null,
        born_again_when: null,
        born_again_where: null,
        entry_source: "web_qr" as const,
      };

      await expect(
        sendFirstTimerWelcomeEmail(throwingInput)
      ).resolves.toEqual({
        sent: false,
        error: "Simulated payload formatting error",
      });

      await expect(
        sendFirstTimerPastorAlertEmail(throwingInput)
      ).resolves.toEqual({
        sent: false,
        error: "Simulated payload formatting error",
      });
    } finally {
      errSpy.mockRestore();
    }

    const sampleRow = {
      id: "row-1",
      visit_type: "first_timer",
      visit_date: "2026-12-24",
      title: "Mr.",
      full_name: "Bola Tinubu",
      phone: "08031112233",
      email: null,
      birth_day: null,
      birth_month: null,
      age_group: null,
      marital_status: null,
      occupation: null,
      home_address: null,
      nearest_bus_stop: null,
      time_available_at_home: null,
      needs_counseling: false,
      is_born_again: null,
      born_again_when: null,
      born_again_where: null,
      entry_source: "paper_card",
      follow_up_status: "new",
      follow_up_notes: null,
      contacted_at: null,
      handled_by: null,
      created_at: "2026-12-24T10:00:00Z",
      updated_at: "2026-12-24T10:00:00Z",
      admin_profiles: null,
    };

    expect(
      findMatchingPaperCard(
        [
          { ...sampleRow, id: "row-web", entry_source: "web_qr" },
          sampleRow,
        ],
        {
          full_name: "  bola tinubu  ",
          phone: "0803 111 2233",
          visit_date: "2026-12-24",
        }
      )?.id
    ).toBe("row-1");

    expect(
      findMatchingPaperCard([sampleRow], {
        full_name: "Bola Tinubu",
        phone: "0803 111 2233",
        visit_date: "2026-12-25",
      })
    ).toBeUndefined();
  });
});
