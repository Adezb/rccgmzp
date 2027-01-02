import { describe, expect, it } from "vitest";
import {
  AUDIO_MAX_BYTES,
  calculateProportionalDimensions,
  IMAGE_MAX_HEIGHT,
  IMAGE_MAX_WIDTH,
  validateAudioMp3File,
} from "@/lib/media/compress-image";
import {
  buildSermonMp3DownloadUrl,
  extractStorageObjectPath,
  isDefaultSermonCover,
  sanitizePostgrestSearchTerm,
  toCssBackgroundImageUrl,
} from "@/lib/media/storage";
import {
  parseYouTubeVideoId,
  sermonFormSchema,
  slugifyText,
  toYouTubeNoCookieEmbedUrl,
} from "@/lib/validators/sermon";
import {
  normalizeAndValidateSegmentSlug,
  wordSegmentBaseSchema,
} from "@/lib/validators/word-segment";
import {
  buildWordWhatsAppShareUrl,
  extractPlainTextFromRichText,
  isSafeRichTextHref,
  parseSerializedRichTextJson,
  plainTextToRichTextDoc,
  resolveRichTextLink,
  RICH_TEXT_MAX_BYTES,
  validateAndNormalizeRichTextDoc,
} from "@/lib/word/rich-text";

describe("sermonFormSchema (ADR-0004 optional media)", () => {
  it("accepts a text-only devotional with empty optional media fields", () => {
    const parsed = sermonFormSchema.safeParse({
      title: "Possessing Your Possessions",
      slug: "",
      preacher: "Pastor-in-Charge",
      scripture_reference: "Obadiah 1:17",
      sermon_date: "2026-11-22",
      devotional_text:
        "Upon Mount Zion there shall be deliverance and holiness for the people of God.",
      youtube_url: "",
      cover_image_url: "",
      audio_mp3_url: "",
      is_published: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.youtube_url).toBeNull();
      expect(parsed.data.cover_image_url).toBeNull();
      expect(parsed.data.audio_mp3_url).toBeNull();
      expect(parsed.data.linked_hymn_number).toBeNull();
      expect(parsed.data.is_published).toBe(true);
    }
  });

  it("validates optional linked_hymn_number cleanly (integer, blank to null, rejects invalid)", () => {
    const base = {
      title: "Trust and Obey",
      preacher: "Pastor",
      sermon_date: "2026-12-22",
      devotional_text:
        "When we walk with the Lord in the light of His Word, what a glory He sheds on our way.",
    };

    const withStringNumber = sermonFormSchema.safeParse({
      ...base,
      linked_hymn_number: "409",
    });
    expect(withStringNumber.success).toBe(true);
    if (withStringNumber.success) {
      expect(withStringNumber.data.linked_hymn_number).toBe(409);
    }

    const withInt = sermonFormSchema.safeParse({
      ...base,
      linked_hymn_number: 12,
    });
    expect(withInt.success).toBe(true);
    if (withInt.success) {
      expect(withInt.data.linked_hymn_number).toBe(12);
    }

    for (const emptyVal of ["", "   ", null, undefined]) {
      const res = sermonFormSchema.safeParse({
        ...base,
        linked_hymn_number: emptyVal,
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.linked_hymn_number).toBeNull();
      }
    }

    for (const badVal of [0, -5, "-5", 409.5, "409.5", "abc", 10000]) {
      const res = sermonFormSchema.safeParse({
        ...base,
        linked_hymn_number: badVal,
      });
      expect(res.success).toBe(false);
    }
  });

  it("rejects invalid YouTube URLs when provided", () => {
    const parsed = sermonFormSchema.safeParse({
      title: "Grace Upon Grace",
      preacher: "Pastor",
      scripture_reference: "John 1:16",
      sermon_date: "2026-11-22",
      devotional_text:
        "From His fullness we have all received grace upon grace in Christ Jesus.",
      youtube_url: "https://example.com/not-youtube",
      cover_image_url: "",
      audio_mp3_url: "",
      is_published: false,
    });

    expect(parsed.success).toBe(false);
  });
});

describe("YouTube & slug helpers", () => {
  it("parses watch, short, and live YouTube URLs into youtube-nocookie embeds", () => {
    expect(parseYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(parseYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(parseYouTubeVideoId("https://www.youtube.com/live/dQw4w9WgXcQ?si=abc")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(toYouTubeNoCookieEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
    );
  });

  it("slugifies titles cleanly", () => {
    expect(slugifyText("Walking in God's Holiness & Power!")).toBe(
      "walking-in-gods-holiness-power"
    );
  });
});

describe("Media storage & MP3 validation helpers", () => {
  it("appends ?download=<slug>.mp3 for cross-origin Supabase MP3 downloads", () => {
    const url =
      "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/sermon-audio/1732-message.mp3";
    expect(buildSermonMp3DownloadUrl(url, "Possessing Your Possessions!")).toBe(
      `${url}?download=possessing-your-possessions.mp3`
    );
  });

  it("extracts bucket object paths and sanitizes PostgREST filter tokens", () => {
    expect(
      extractStorageObjectPath(
        "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/sermon-covers/abc%20123.webp?v=1",
        "sermon-covers"
      )
    ).toBe("abc 123.webp");
    expect(sanitizePostgrestSearchTerm("faith, (hope)* %grace\\")).toBe(
      "faith hope grace"
    );
  });

  it("validates MP3 MIME type and 25 MB limit", () => {
    const validFile = new File([new Uint8Array(1024)], "sunday-word.mp3", {
      type: "audio/mpeg",
    });
    expect(validateAudioMp3File(validFile)).toEqual({ ok: true });

    const wrongType = new File([new Uint8Array(1024)], "notes.wav", {
      type: "audio/wav",
    });
    expect(validateAudioMp3File(wrongType).ok).toBe(false);

    const oversized = {
      name: "long-sermon.mp3",
      type: "audio/mpeg",
      size: AUDIO_MAX_BYTES + 1,
    } as File;
    expect(validateAudioMp3File(oversized).ok).toBe(false);
  });

  it("preserves natural aspect ratio without cropping or upscaling across orientations", () => {
    expect(IMAGE_MAX_WIDTH).toBe(1600);
    expect(IMAGE_MAX_HEIGHT).toBe(1600);

    // Small portrait (Sunday School Student's Manual) stays exact, never upscaled or cropped
    expect(calculateProportionalDimensions(154, 300)).toEqual({
      width: 154,
      height: 300,
    });

    // High-res tall portrait is bounded proportionally by maxHeight
    expect(calculateProportionalDimensions(1200, 3200)).toEqual({
      width: 600,
      height: 1600,
    });
    expect(calculateProportionalDimensions(900, 2400, 1200, 1200)).toEqual({
      width: 450,
      height: 1200,
    });

    // Square images keep 1:1 ratio without upscaling
    expect(calculateProportionalDimensions(600, 600)).toEqual({
      width: 600,
      height: 600,
    });
    expect(calculateProportionalDimensions(2400, 2400)).toEqual({
      width: 1600,
      height: 1600,
    });

    // Landscape 4:3 and 16:9 preserve ratio and never crop to 16:9
    expect(calculateProportionalDimensions(2000, 1500)).toEqual({
      width: 1600,
      height: 1200,
    });
    expect(calculateProportionalDimensions(3840, 2160)).toEqual({
      width: 1600,
      height: 900,
    });
    expect(calculateProportionalDimensions(800, 450)).toEqual({
      width: 800,
      height: 450,
    });

    // Invalid inputs throw
    expect(() => calculateProportionalDimensions(0, 300)).toThrow();
    expect(() => calculateProportionalDimensions(154, -10)).toThrow();
    expect(() => calculateProportionalDimensions(Number.NaN, 300)).toThrow();
  });

  it("identifies default sermon covers and safely escapes CSS background URLs", () => {
    expect(isDefaultSermonCover(null)).toBe(true);
    expect(isDefaultSermonCover("/images/sermon-image.webp")).toBe(true);
    expect(isDefaultSermonCover("/images/sermon-image.webp?v=2")).toBe(true);
    expect(isDefaultSermonCover("/images/default-sermon-cover.webp")).toBe(true);
    expect(
      isDefaultSermonCover(
        "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/sermon-covers/cover.webp"
      )
    ).toBe(false);
    expect(isDefaultSermonCover("blob:https://rccgmzp.com/abc-123")).toBe(false);

    expect(
      toCssBackgroundImageUrl("https://example.com/a\"b\\c) d\n.webp")
    ).toBe('url("https://example.com/a\\"b\\\\c) d.webp")');
  });
});

describe("Sprint 2A: Rich-Text Tiptap v3 AST validation, sanitization & Word Hub helpers", () => {
  it("validates and normalizes realistic Tiptap v3 editor.getJSON() documents including null defaults", () => {
    const tiptapV3Doc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2, textAlign: "center" },
          content: [{ type: "text", text: "Walking in Victory" }],
        },
        {
          type: "paragraph",
          attrs: { textAlign: null },
          content: [
            { type: "text", text: "Read ", marks: [{ type: "bold" }] },
            {
              type: "text",
              text: "RCCG Mount Zion Parish",
              marks: [
                { type: "italic" },
                { type: "underline" },
                {
                  type: "link",
                  attrs: {
                    href: "https://rccgmzp.com/sermons",
                    target: "_blank",
                    rel: "noopener noreferrer nofollow",
                    class: null,
                  },
                },
              ],
            },
            { type: "hardBreak" },
            {
              type: "text",
              text: "Hymn 409",
              marks: [{ type: "link", attrs: { href: "/hymns/409" } }],
            },
            { type: "hardBreak" },
            {
              type: "text",
              text: "External Bible",
              marks: [
                {
                  type: "link",
                  attrs: { href: "https://www.biblegateway.com/passage/?search=Psalm+23" },
                },
              ],
            },
            { type: "hardBreak" },
            { type: "text", text: "Stay anchored in prayer." },
          ],
        },
        {
          type: "blockquote",
          content: [
            {
              type: "paragraph",
              attrs: { textAlign: "left" },
              content: [{ type: "text", text: "Upon Mount Zion there shall be deliverance." }],
            },
          ],
        },
        {
          type: "orderedList",
          attrs: { start: 1, type: null },
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "First step of faith" }],
                },
              ],
            },
          ],
        },
      ],
    };

    const res = validateAndNormalizeRichTextDoc(tiptapV3Doc);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.doc.content[0]).toEqual({
        type: "heading",
        attrs: { level: 2, textAlign: "center" },
        content: [{ type: "text", text: "Walking in Victory" }],
      });
      const para = res.doc.content[1];
      expect(para?.type).toBe("paragraph");
      if (para && para.type === "paragraph") {
        expect(para.attrs).toBeUndefined();
        expect(para.content?.[1]).toEqual({
          type: "text",
          text: "RCCG Mount Zion Parish",
          marks: [
            { type: "italic" },
            { type: "underline" },
            {
              type: "link",
              attrs: {
                href: "/sermons",
              },
            },
          ],
        });
        expect(para.content?.[3]).toEqual({
          type: "text",
          text: "Hymn 409",
          marks: [{ type: "link", attrs: { href: "/hymns/409" } }],
        });
        expect(para.content?.[5]).toEqual({
          type: "text",
          text: "External Bible",
          marks: [
            {
              type: "link",
              attrs: {
                href: "https://www.biblegateway.com/passage/?search=Psalm+23",
                target: "_blank",
                rel: "noopener noreferrer",
              },
            },
          ],
        });
      }
      expect(res.doc.content[3]).toEqual({
        type: "orderedList",
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "First step of faith" }],
              },
            ],
          },
        ],
      });

      const plain = extractPlainTextFromRichText(res.doc);
      expect(plain).toContain("Walking in Victory");
      expect(plain).toContain("RCCG Mount Zion Parish\nHymn 409\nExternal Bible\nStay anchored in prayer.");
    }
  });

  it("resolves internal parish paths & canonical hosts to same-tab links, keeps externals new-tab, and blocks unsafe URIs", () => {
    // Internal paths & canonical parish hosts
    expect(resolveRichTextLink("/hymns/409")).toEqual({
      kind: "internal",
      href: "/hymns/409",
    });
    expect(resolveRichTextLink("/sermons/gratitude?tab=1#notes")).toEqual({
      kind: "internal",
      href: "/sermons/gratitude?tab=1#notes",
    });
    expect(resolveRichTextLink("https://rccgmzp.com/hymns/409")).toEqual({
      kind: "internal",
      href: "/hymns/409",
    });
    expect(resolveRichTextLink("https://www.rccgmzp.com/events")).toEqual({
      kind: "internal",
      href: "/events",
    });
    expect(resolveRichTextLink("https://rccgmzp.com")).toEqual({
      kind: "internal",
      href: "/",
    });

    // External URLs
    expect(resolveRichTextLink("https://bible.com/bible/1/PSA.23")).toEqual({
      kind: "external",
      href: "https://bible.com/bible/1/PSA.23",
    });
    expect(resolveRichTextLink("https://rccgmzp.com.evil.com/hymns/409")).toEqual({
      kind: "external",
      href: "https://rccgmzp.com.evil.com/hymns/409",
    });
    expect(resolveRichTextLink("http://localhost:3000/sermons")).toEqual({
      kind: "external",
      href: "http://localhost:3000/sermons",
    });
    expect(resolveRichTextLink("mailto:prayer@rccgmzp.com")).toEqual({
      kind: "external",
      href: "mailto:prayer@rccgmzp.com",
    });

    expect(isSafeRichTextHref("/hymns/409")).toBe(true);
    expect(isSafeRichTextHref("https://rccgmzp.com")).toBe(true);
    expect(isSafeRichTextHref("http://localhost:3000/sermons")).toBe(true);
    expect(isSafeRichTextHref("mailto:prayer@rccgmzp.com")).toBe(true);

    // Rejected unsafe URIs & open-redirect attempts
    for (const unsafe of [
      "//evil.example.com",
      "/\\evil.com",
      "\\evil.com",
      "https://rccgmzp.com//evil.com",
      "javascript:alert(1)",
      "  JaVaScRiPt:alert(1)",
      "java\tscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "hymns/409",
    ]) {
      expect(isSafeRichTextHref(unsafe)).toBe(false);
      expect(resolveRichTextLink(unsafe)).toBeNull();
    }

    const xssDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Click",
              marks: [
                {
                  type: "link",
                  attrs: { href: "javascript:alert(document.cookie)" },
                },
              ],
            },
          ],
        },
      ],
    };
    expect(validateAndNormalizeRichTextDoc(xssDoc).ok).toBe(false);

    const disallowedNodeDoc = {
      type: "doc",
      content: [{ type: "script", content: [{ type: "text", text: "bad" }] }],
    };
    expect(validateAndNormalizeRichTextDoc(disallowedNodeDoc).ok).toBe(false);

    const h1Doc = {
      type: "doc",
      content: [{ type: "heading", attrs: { level: 1 } }],
    };
    expect(validateAndNormalizeRichTextDoc(h1Doc).ok).toBe(false);

    // Nested bulletList/listItem depth: 3 levels (depth 8) passes, 4 levels (depth 9+) fails
    const buildNestedList = (levels: number): Record<string, unknown> => {
      let current: Record<string, unknown> = {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Leaf item" }],
              },
            ],
          },
        ],
      };
      for (let i = 1; i < levels; i += 1) {
        current = {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Parent item" }],
                },
                current,
              ],
            },
          ],
        };
      }
      return current;
    };

    const allowedDepthRes = validateAndNormalizeRichTextDoc({
      type: "doc",
      content: [buildNestedList(3)],
    });
    expect(allowedDepthRes.ok).toBe(true);

    const exceededDepthRes = validateAndNormalizeRichTextDoc({
      type: "doc",
      content: [buildNestedList(4)],
    });
    expect(exceededDepthRes.ok).toBe(false);
    if (!exceededDepthRes.ok) {
      expect(exceededDepthRes.error).toContain("nesting depth exceeds maximum");
    }

    // List items must begin with a paragraph, allowing H2/H3 headings & nested lists afterwards
    const headingInListDoc = {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Point summary line." }],
                },
                {
                  type: "heading",
                  attrs: { level: 2, textAlign: "left" },
                  content: [{ type: "text", text: "Point One Heading" }],
                },
              ],
            },
          ],
        },
      ],
    };
    const headingInListRes = validateAndNormalizeRichTextDoc(headingInListDoc);
    expect(headingInListRes.ok).toBe(true);
    if (headingInListRes.ok) {
      expect(extractPlainTextFromRichText(headingInListRes.doc)).toContain(
        "Point summary line.\nPoint One Heading"
      );
    }

    const headingFirstListRes = validateAndNormalizeRichTextDoc({
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "heading",
                  attrs: { level: 2, textAlign: "left" },
                  content: [{ type: "text", text: "Missing leading paragraph" }],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(headingFirstListRes.ok).toBe(false);

    const h1InListDoc = {
      type: "doc",
      content: [
        {
          type: "orderedList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Lead paragraph" }],
                },
                {
                  type: "heading",
                  attrs: { level: 1 },
                  content: [{ type: "text", text: "Disallowed H1" }],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(validateAndNormalizeRichTextDoc(h1InListDoc).ok).toBe(false);

    // Single-level and nested blockquotes match StarterKit schema while respecting max depth
    const nestedBlockquoteRes = validateAndNormalizeRichTextDoc({
      type: "doc",
      content: [
        {
          type: "blockquote",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Outer quote." }],
            },
            {
              type: "blockquote",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Inner quote." }],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(nestedBlockquoteRes.ok).toBe(true);
    if (nestedBlockquoteRes.ok) {
      expect(extractPlainTextFromRichText(nestedBlockquoteRes.doc)).toContain(
        "Outer quote.\n\nInner quote."
      );
    }

    let deepBlockquote: Record<string, unknown> = {
      type: "blockquote",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Too deep" }] }],
    };
    for (let i = 0; i < 8; i += 1) {
      deepBlockquote = { type: "blockquote", content: [deepBlockquote] };
    }
    const tooDeepBlockquoteRes = validateAndNormalizeRichTextDoc({
      type: "doc",
      content: [deepBlockquote],
    });
    expect(tooDeepBlockquoteRes.ok).toBe(false);

    // Oversized > 200 KB rejected for both JSON strings and object-valued inputs
    const oversizedDocObj = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "a".repeat(RICH_TEXT_MAX_BYTES + 100) }],
        },
      ],
    };
    const oversizedJson = JSON.stringify(oversizedDocObj);
    expect(parseSerializedRichTextJson(oversizedJson).ok).toBe(false);

    const oversizedObjectForm = sermonFormSchema.safeParse({
      title: "Oversized Rich Object",
      preacher: "Pastor",
      sermon_date: "2026-12-22",
      devotional_text: "",
      content_json: oversizedDocObj,
    });
    expect(oversizedObjectForm.success).toBe(false);
    if (!oversizedObjectForm.success) {
      expect(
        oversizedObjectForm.error.flatten().fieldErrors.content_json?.[0]
      ).toContain("200 KB");
    }
  });

  it("round-trips legacy plain text to rich-text doc and formats WhatsApp share links", () => {
    const legacy = "First line\nSecond line\n\nSecond paragraph here.";
    const doc = plainTextToRichTextDoc(legacy);
    expect(doc.content).toHaveLength(2);
    expect(extractPlainTextFromRichText(doc)).toBe(legacy);

    const waUrl = buildWordWhatsAppShareUrl({
      segmentName: "Daily Devotionals",
      title: "Grace Abounds",
      slug: "grace-abounds",
      memoryVerse: "My grace is sufficient for thee.",
      scriptureReference: "2 Corinthians 12:9",
      siteUrl: "https://rccgmzp.com",
    });
    const decoded = decodeURIComponent(waUrl);
    expect(decoded).toContain("*Daily Devotionals* — Grace Abounds");
    expect(decoded).toContain("Scripture: 2 Corinthians 12:9");
    expect(decoded).toContain('Memory Verse: "My grace is sufficient for thee."');
    expect(decoded).not.toContain("Hymn:");
    expect(decoded).toContain("https://rccgmzp.com/sermons/grace-abounds");

    const waUrlWithHymn = buildWordWhatsAppShareUrl({
      segmentName: "Daily Devotionals",
      title: "Grace Abounds",
      slug: "grace-abounds",
      memoryVerse: "My grace is sufficient for thee.",
      scriptureReference: "2 Corinthians 12:9",
      linkedHymn: { number: 409, title: "When We Walk with the Lord" },
      siteUrl: "https://rccgmzp.com",
    });
    const decodedWithHymn = decodeURIComponent(waUrlWithHymn);
    expect(decodedWithHymn).toContain("Hymn: 409 — When We Walk with the Lord");
    expect(decodedWithHymn).toContain("https://rccgmzp.com/sermons/grace-abounds");
  });

  it("accepts devotional fields with nullable scripture_reference and enforces >= 20 plain-text chars inside content_json", () => {
    const validDevotional = sermonFormSchema.safeParse({
      segment_id: "936c4fba-95f7-46c2-88fa-bcbfdb9d561b",
      title: "Open Heavens — Steadfast Love",
      preacher: "Pastor E.A. Adeboye",
      scripture_reference: "",
      memory_verse: "His mercies are new every morning.",
      attribution: "Open Heavens by Pastor E.A. Adeboye",
      sermon_date: "2026-12-22",
      devotional_text: "",
      content_json: JSON.stringify({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "The steadfast love of the Lord never ceases; His mercies never come to an end.",
              },
            ],
          },
        ],
      }),
      youtube_url: "",
      cover_image_url: "",
      audio_mp3_url: "",
      is_published: true,
    });
    expect(validDevotional.success).toBe(true);
    if (validDevotional.success) {
      expect(validDevotional.data.scripture_reference).toBeNull();
      expect(validDevotional.data.memory_verse).toBe(
        "His mercies are new every morning."
      );
      expect(validDevotional.data.devotional_text).toContain(
        "steadfast love of the Lord"
      );
    }

    const shortRichText = sermonFormSchema.safeParse({
      title: "Short Entry",
      preacher: "Pastor",
      sermon_date: "2026-12-22",
      devotional_text: "",
      content_json: JSON.stringify({
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Too short" }] }],
      }),
    });
    expect(shortRichText.success).toBe(false);
    if (!shortRichText.success) {
      expect(shortRichText.error.flatten().fieldErrors.content_json?.[0]).toContain(
        "20 characters"
      );
    }
  });

  it("validates wordSegmentBaseSchema and slug normalization", () => {
    const parsed = wordSegmentBaseSchema.safeParse({
      name: "Sunday School Lessons",
      slug: "",
      short_label: "Sunday School",
      description: "Weekly Sunday school manuals",
      sort_order: "4",
      is_active: true,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const slugCheck = normalizeAndValidateSegmentSlug(
        parsed.data.name,
        parsed.data.slug
      );
      expect(slugCheck).toEqual({ ok: true, slug: "sunday-school-lessons" });
    }
  });
});
