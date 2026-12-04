import { describe, expect, it } from "vitest";
import { AUDIO_MAX_BYTES, validateAudioMp3File } from "@/lib/media/compress-image";
import {
  buildSermonMp3DownloadUrl,
  extractStorageObjectPath,
  sanitizePostgrestSearchTerm,
} from "@/lib/media/storage";
import {
  parseYouTubeVideoId,
  sermonFormSchema,
  slugifyText,
  toYouTubeNoCookieEmbedUrl,
} from "@/lib/validators/sermon";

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
      expect(parsed.data.is_published).toBe(true);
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
});
