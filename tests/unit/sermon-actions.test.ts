import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PushDeliveryResult } from "@/lib/push/onesignal";
import {
  extractPlainTextFromRichText,
  plainTextToRichTextDoc,
} from "@/lib/word/rich-text";

const {
  insertedPayloads,
  updatedPayloads,
  mockRevalidatePath,
  mockRedirect,
  mockRequireActiveAdmin,
  mockGetOneSignalServerStatus,
  mockDispatchAndLogPushNotification,
  mockWordSegmentLookupResult,
} = vi.hoisted(() => ({
  insertedPayloads: [] as Array<Record<string, unknown>>,
  updatedPayloads: [] as Array<Record<string, unknown>>,
  mockRevalidatePath: vi.fn(),
  mockRedirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
  mockRequireActiveAdmin: vi.fn(async () => ({
    id: "11111111-1111-4111-8111-111111111111",
    email: "admin@rccgmzp.test",
    full_name: "Test Admin",
    role: "editor" as const,
    is_active: true,
  })),
  mockGetOneSignalServerStatus: vi.fn(() => ({
    configured: false,
    hasAppId: false,
    hasRestApiKey: false,
  })),
  mockDispatchAndLogPushNotification: vi.fn(
    async (): Promise<PushDeliveryResult> => ({
      ok: true,
      notificationId: "notif-123",
      recipients: 10,
    })
  ),
  mockWordSegmentLookupResult: vi.fn(async () => ({
    data: {
      id: "22222222-2222-4222-8222-222222222222",
      slug: "daily-devotionals",
    } as { id?: string; slug?: string } | null,
    error: null as { message: string } | null,
  })),
}));

vi.mock("@/lib/auth/admin", () => ({
  requireActiveAdmin: mockRequireActiveAdmin,
}));

vi.mock("@/lib/push/onesignal", () => ({
  getOneSignalServerStatus: mockGetOneSignalServerStatus,
  dispatchAndLogPushNotification: mockDispatchAndLogPushNotification,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    from: (table: string) => {
      if (table === "word_segments") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: mockWordSegmentLookupResult,
            }),
          }),
        };
      }

      if (table === "sermons") {
        return {
          insert: (payload: Record<string, unknown>) => {
            insertedPayloads.push(payload);
            return {
              select: () => ({
                single: async () => ({
                  data: { id: "44444444-4444-4444-8444-444444444444" },
                  error: null,
                }),
              }),
            };
          },
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  slug: "existing-sermon-slug",
                  segment_id: "22222222-2222-4222-8222-222222222222",
                  cover_image_url: null,
                  audio_mp3_url: null,
                },
                error: null,
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => ({
            eq: async () => {
              updatedPayloads.push(payload);
              return { error: null };
            },
          }),
        };
      }

      throw new Error(`Unexpected table queried in test: ${table}`);
    },
  })),
}));

import {
  createSermonAction,
  updateSermonAction,
} from "@/app/admin/(dashboard)/sermons/actions";

function buildValidRichDoc() {
  return {
    type: "doc" as const,
    content: [
      {
        type: "heading" as const,
        attrs: { level: 2 as const, textAlign: "left" as const },
        content: [{ type: "text" as const, text: "Walking In Victory" }],
      },
      {
        type: "paragraph" as const,
        attrs: { textAlign: "left" as const },
        content: [
          {
            type: "text" as const,
            text: "For whatsoever is born of God overcometh the world.",
          },
        ],
      },
    ],
  };
}

function buildSermonFormData(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData();
  fd.set("segment_id", "22222222-2222-4222-8222-222222222222");
  fd.set("title", "Victory Through Faith");
  fd.set("slug", "victory-through-faith");
  fd.set("preacher", "Pastor-in-Charge");
  fd.set("scripture_reference", "1 John 5:4");
  fd.set("memory_verse", "This is the victory that overcometh the world.");
  fd.set("attribution", "Sunday Service");
  fd.set("sermon_date", "2026-12-22");
  fd.set("devotional_text", "Tampered client plain text must be ignored");
  fd.set("content_json", JSON.stringify(buildValidRichDoc()));
  fd.set("is_published", "on");

  for (const [k, v] of Object.entries(overrides)) {
    fd.set(k, v);
  }
  return fd;
}

describe("createSermonAction & updateSermonAction server-side plain-text derivation", () => {
  beforeEach(() => {
    insertedPayloads.length = 0;
    updatedPayloads.length = 0;
    mockRevalidatePath.mockClear();
    mockRedirect.mockClear();
    mockGetOneSignalServerStatus.mockReturnValue({
      configured: false,
      hasAppId: false,
      hasRestApiKey: false,
    });
    mockDispatchAndLogPushNotification.mockClear();
    mockWordSegmentLookupResult.mockReset();
    mockWordSegmentLookupResult.mockResolvedValue({
      data: {
        id: "22222222-2222-4222-8222-222222222222",
        slug: "daily-devotionals",
      },
      error: null,
    });
  });

  it("derives and writes non-empty devotional_text from validated content_json in createSermonAction", async () => {
    const expectedPlainText = extractPlainTextFromRichText(buildValidRichDoc());
    const formData = buildSermonFormData();

    await expect(createSermonAction({}, formData)).rejects.toThrow(
      "NEXT_REDIRECT"
    );

    expect(insertedPayloads).toHaveLength(1);
    expect(insertedPayloads[0]?.devotional_text).toBe(expectedPlainText);
    expect(insertedPayloads[0]?.devotional_text).not.toBe("");
    expect(insertedPayloads[0]?.devotional_text).not.toContain("Tampered");
    expect(insertedPayloads[0]?.linked_hymn_number).toBeNull();
  });

  it("persists linked_hymn_number on create and allows clearing it to null on update", async () => {
    const createForm = buildSermonFormData({ linked_hymn_number: "409" });
    await expect(createSermonAction({}, createForm)).rejects.toThrow(
      "NEXT_REDIRECT"
    );
    expect(insertedPayloads).toHaveLength(1);
    expect(insertedPayloads[0]?.linked_hymn_number).toBe(409);

    const clearForm = buildSermonFormData({ linked_hymn_number: "" });
    await expect(
      updateSermonAction(
        "33333333-3333-4333-8333-333333333333",
        {},
        clearForm
      )
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(updatedPayloads).toHaveLength(1);
    expect(updatedPayloads[0]?.linked_hymn_number).toBeNull();
  });

  it("derives and writes non-empty devotional_text from validated content_json in updateSermonAction", async () => {
    const expectedPlainText = extractPlainTextFromRichText(buildValidRichDoc());
    const formData = buildSermonFormData({ devotional_text: "" });

    await expect(
      updateSermonAction(
        "33333333-3333-4333-8333-333333333333",
        {},
        formData
      )
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(updatedPayloads).toHaveLength(1);
    expect(updatedPayloads[0]?.devotional_text).toBe(expectedPlainText);
    expect(updatedPayloads[0]?.devotional_text).not.toBe("");
  });

  it("rejects omitted/empty content_json even when client sends >= 20 chars of raw devotional_text", async () => {
    const formData = buildSermonFormData({
      content_json: "",
      devotional_text:
        "Forged plain text longer than twenty characters without rich JSON.",
    });

    const createResult = await createSermonAction({}, formData);
    expect(
      createResult.fieldErrors?.content_json?.[0] ??
        createResult.fieldErrors?.devotional_text?.[0]
    ).toContain("20 characters");
    expect(insertedPayloads).toHaveLength(0);

    const updateResult = await updateSermonAction(
      "33333333-3333-4333-8333-333333333333",
      {},
      formData
    );
    expect(
      updateResult.fieldErrors?.content_json?.[0] ??
        updateResult.fieldErrors?.devotional_text?.[0]
    ).toContain("20 characters");
    expect(updatedPayloads).toHaveLength(0);
  });

  it("preserves legacy plain-text devotional content converted via plainTextToRichTextDoc when editing only the title", async () => {
    const legacyPlainText =
      "Legacy Sunday sermon notes stored before content_json existed.\n\nSecond paragraph preserved intact.";
    const convertedDoc = plainTextToRichTextDoc(legacyPlainText);
    const formData = buildSermonFormData({
      title: "Updated Title Only",
      devotional_text: "",
      content_json: JSON.stringify(convertedDoc),
    });

    await expect(
      updateSermonAction(
        "33333333-3333-4333-8333-333333333333",
        {},
        formData
      )
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(updatedPayloads).toHaveLength(1);
    expect(updatedPayloads[0]?.title).toBe("Updated Title Only");
    expect(updatedPayloads[0]?.devotional_text).toBe(legacyPlainText);
    expect(updatedPayloads[0]?.content_json).toEqual(convertedDoc);
  });

  it("redirects cleanly without ?push= on routine saves when notify_subscribers is unchecked", async () => {
    const formData = buildSermonFormData();

    await expect(createSermonAction({}, formData)).rejects.toThrow(
      "NEXT_REDIRECT"
    );

    expect(mockRedirect).toHaveBeenCalledWith("/admin/sermons");
    expect(mockDispatchAndLogPushNotification).not.toHaveBeenCalled();
  });

  it("dispatches push alert when notify_subscribers is checked and never fails save if push delivery errors", async () => {
    mockGetOneSignalServerStatus.mockReturnValue({
      configured: true,
      hasAppId: true,
      hasRestApiKey: true,
    });
    mockDispatchAndLogPushNotification.mockResolvedValueOnce({
      ok: false,
      notificationId: null,
      recipients: null,
      error: "OneSignal API error (500)",
    });

    const formData = buildSermonFormData({ notify_subscribers: "on" });

    await expect(createSermonAction({}, formData)).rejects.toThrow(
      "NEXT_REDIRECT"
    );

    expect(insertedPayloads).toHaveLength(1);
    expect(mockDispatchAndLogPushNotification).toHaveBeenCalledTimes(1);
    expect(mockRedirect).toHaveBeenCalledWith("/admin/sermons?push=failed");
  });

  it("aborts sermon push notification without falling back to sermons when segment lookup fails", async () => {
    mockGetOneSignalServerStatus.mockReturnValue({
      configured: true,
      hasAppId: true,
      hasRestApiKey: true,
    });
    mockWordSegmentLookupResult.mockResolvedValueOnce({
      data: null,
      error: { message: "Database lookup failed" },
    });

    const formData = buildSermonFormData({ notify_subscribers: "on" });

    await expect(createSermonAction({}, formData)).rejects.toThrow(
      "NEXT_REDIRECT"
    );

    expect(insertedPayloads).toHaveLength(1);
    expect(mockDispatchAndLogPushNotification).not.toHaveBeenCalled();
    expect(mockRedirect).toHaveBeenCalledWith("/admin/sermons?push=failed");
  });
});
