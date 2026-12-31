import { createElement } from "react";
import { describe, expect, it } from "vitest";
import {
  formatPulpitPdfFilename,
  maskTestimonyDisplayName,
  selectManualServiceTestimonies,
  selectUnreadServiceTestimonies,
  toPulpitTestimonyItem,
} from "@/lib/pdf/pulpit-helpers";
import {
  createPulpitTestimoniesPdfElement,
  PulpitTestimoniesDocument,
} from "@/lib/pdf/PulpitTestimoniesDocument";
import type { Testimony } from "@/types/database";

function makeTestimony(overrides: Partial<Testimony>): Testimony {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    author_name: "Sister Esther Balogun",
    author_email: "esther@example.com",
    author_phone: "+2348011112222",
    category: "Thanksgiving",
    title: "God Granted Peace and Restoration",
    body: "The Lord restored my health completely and brought peace to our family this month.",
    submission_type: "written",
    audio_storage_path: null,
    audio_mime_type: null,
    audio_duration_seconds: null,
    audio_size_bytes: null,
    audio_public_consent: false,
    pulpit_summary: null,
    is_anonymous: false,
    consent_read_in_service: true,
    consent_publish_online: true,
    amen_count: 0,
    status: "approved",
    is_read_in_service: false,
    read_in_service_at: null,
    created_at: "2026-11-22T09:00:00.000Z",
    updated_at: "2026-11-22T09:00:00.000Z",
    ...overrides,
  };
}

describe("Pulpit PDF selection and privacy helpers (ADR-0005)", () => {
  it("masks author names as Anonymous Member when is_anonymous is true and strips contact PII", () => {
    expect(maskTestimonyDisplayName("Brother John Doe", true)).toBe(
      "Anonymous Member"
    );
    expect(maskTestimonyDisplayName("Brother John Doe", false)).toBe(
      "Brother John Doe"
    );

    const sanitized = toPulpitTestimonyItem(
      makeTestimony({
        author_name: "Confidential Author",
        author_email: "secret@example.com",
        author_phone: "+2348099998888",
        is_anonymous: true,
      })
    );

    expect(sanitized.display_name).toBe("Anonymous Member");
    expect("author_email" in sanitized).toBe(false);
    expect("author_phone" in sanitized).toBe(false);
  });

  it("selectUnreadServiceTestimonies includes service-only approved unread rows even when online consent is false", () => {
    const rows: Testimony[] = [
      makeTestimony({
        id: "unread-public",
        created_at: "2026-11-22T10:00:00.000Z",
        consent_publish_online: true,
      }),
      makeTestimony({
        id: "unread-service-only",
        created_at: "2026-11-22T08:00:00.000Z",
        consent_read_in_service: true,
        consent_publish_online: false,
        is_read_in_service: false,
        status: "approved",
      }),
      makeTestimony({
        id: "already-read",
        is_read_in_service: true,
      }),
      makeTestimony({
        id: "pending-row",
        status: "pending",
      }),
      makeTestimony({
        id: "archived-row",
        status: "archived",
      }),
      makeTestimony({
        id: "online-only",
        consent_read_in_service: false,
        consent_publish_online: true,
      }),
    ];

    const selected = selectUnreadServiceTestimonies(rows);
    expect(selected.map((item) => item.id)).toEqual([
      "unread-service-only",
      "unread-public",
    ]);
  });

  it("selectManualServiceTestimonies returns checked approved service-consented rows (even if already read or not online)", () => {
    const rows: Testimony[] = [
      makeTestimony({
        id: "selected-service-only",
        consent_read_in_service: true,
        consent_publish_online: false,
        is_read_in_service: true,
        status: "approved",
      }),
      makeTestimony({
        id: "selected-no-service-consent",
        consent_read_in_service: false,
        status: "approved",
      }),
      makeTestimony({
        id: "unchecked-eligible",
        consent_read_in_service: true,
        status: "approved",
      }),
    ];

    const selected = selectManualServiceTestimonies(rows, [
      "selected-service-only",
      "selected-no-service-consent",
    ]);
    expect(selected.map((item) => item.id)).toEqual(["selected-service-only"]);
  });

  it("formats downloadable Pulpit PDF filename in Africa/Lagos YYYY-MM-DD format", () => {
    const utcTimestamp = new Date("2026-11-25T23:30:00.000Z"); // 2026-11-26 00:30 WAT
    expect(formatPulpitPdfFilename(utcTimestamp)).toBe(
      "rccg-mzp-pulpit-testimonies-2026-11-26.pdf"
    );
  });

  it("instantiates PulpitTestimoniesDocument tree with service-only and anonymous items cleanly", () => {
    const items = [
      toPulpitTestimonyItem(
        makeTestimony({
          id: "doc-1",
          author_name: "Private Member",
          is_anonymous: true,
          consent_publish_online: false,
        })
      ),
    ];

    const element = createElement(PulpitTestimoniesDocument, {
      testimonies: items,
      serviceDateLabel: "Sunday, 29 November 2026",
    });

    const pdfTree = createPulpitTestimoniesPdfElement({
      testimonies: items,
      serviceDateLabel: "Sunday, 29 November 2026",
    });
    const serialized = JSON.stringify(pdfTree);

    expect(element).toBeTruthy();
    expect(element.props.testimonies).toHaveLength(1);
    expect(serialized).toContain("Anonymous Member");
    expect(serialized).toContain("SERVICE ONLY (NOT ONLINE)");
    expect(serialized).not.toContain("Private Member");
    expect(serialized).not.toContain("esther@example.com");
  });

  it("renders pulpit_summary for audio-only testimonies and omits private storage paths", () => {
    const audioRow = makeTestimony({
      id: "audio-doc-1",
      submission_type: "audio",
      body: null,
      audio_storage_path: "audio/123e4567-e89b-12d3-a456-426614174000.m4a",
      audio_mime_type: "audio/mp4",
      audio_duration_seconds: 85,
      audio_size_bytes: 256_000,
      audio_public_consent: false,
      pulpit_summary: "Thanking God for supernatural healing in November.",
    });

    const item = toPulpitTestimonyItem(audioRow);
    expect(item.body).toBe("Thanking God for supernatural healing in November.");
    expect("audio_storage_path" in item).toBe(false);

    const pdfTree = createPulpitTestimoniesPdfElement({
      testimonies: [item],
      serviceDateLabel: "Sunday, 29 November 2026",
    });
    const serialized = JSON.stringify(pdfTree);
    expect(serialized).toContain("VOICE TESTIMONY (01:25)");
    expect(serialized).toContain("Thanking God for supernatural healing in November.");
    expect(serialized).not.toContain("123e4567-e89b-12d3-a456-426614174000");

    const emptyAudioItem = toPulpitTestimonyItem(
      makeTestimony({
        submission_type: "audio",
        body: null,
        pulpit_summary: null,
        audio_storage_path: "audio/123e4567-e89b-12d3-a456-426614174000.m4a",
        audio_mime_type: "audio/mp4",
        audio_duration_seconds: 40,
        audio_size_bytes: 120_000,
      })
    );
    expect(emptyAudioItem.body).toContain("add a Pulpit Summary");
  });
});
