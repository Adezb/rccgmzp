import { beforeEach, describe, expect, it, vi } from "vitest";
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
}));

vi.mock("@/lib/auth/admin", () => ({
  requireActiveAdmin: mockRequireActiveAdmin,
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
              maybeSingle: async () => ({
                data: { id: "22222222-2222-4222-8222-222222222222" },
                error: null,
              }),
            }),
          }),
        };
      }

      if (table === "sermons") {
        return {
          insert: async (payload: Record<string, unknown>) => {
            insertedPayloads.push(payload);
            return { error: null };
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
});
