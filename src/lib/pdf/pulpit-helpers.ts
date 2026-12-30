import type { Testimony } from "@/types/database";

export interface PulpitTestimonyItem {
  id: string;
  display_name: string;
  category: string;
  title: string;
  body: string;
  submission_type: string;
  audio_duration_seconds: number | null;
  created_at: string;
  consent_publish_online: boolean;
  is_anonymous: boolean;
  is_read_in_service: boolean;
}

const MISSING_AUDIO_SUMMARY_PLACEHOLDER =
  "[Voice testimony — add a Pulpit Summary in Admin Console before printing]";

/**
 * Masks the testifier's identity as "Anonymous Member" whenever anonymity is requested.
 */
export function maskTestimonyDisplayName(
  authorName: string,
  isAnonymous: boolean
): string {
  if (isAnonymous) {
    return "Anonymous Member";
  }
  const trimmed = authorName.trim();
  return trimmed.length > 0 ? trimmed : "Parish Member";
}

/**
 * Converts an admin Testimony row into a sanitized Pulpit PDF payload without email/phone PII
 * or private storage paths. Prefers `pulpit_summary` when present so audio testimonies print cleanly.
 */
export function toPulpitTestimonyItem(row: Testimony): PulpitTestimonyItem {
  const printableText =
    row.pulpit_summary?.trim() ||
    row.body?.trim() ||
    MISSING_AUDIO_SUMMARY_PLACEHOLDER;

  return {
    id: row.id,
    display_name: maskTestimonyDisplayName(row.author_name, row.is_anonymous),
    category: row.category,
    title: row.title,
    body: printableText,
    submission_type: row.submission_type,
    audio_duration_seconds: row.audio_duration_seconds,
    created_at: row.created_at,
    consent_publish_online: row.consent_publish_online,
    is_anonymous: row.is_anonymous,
    is_read_in_service: row.is_read_in_service,
  };
}

function compareCreatedAtAsc(a: Testimony, b: Testimony): number {
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

/**
 * Mode 1 (ADR-0005): All approved unread testimonies consented for Sunday service reading,
 * explicitly including rows where `consent_publish_online` is `false`.
 */
export function selectUnreadServiceTestimonies(
  rows: readonly Testimony[]
): Testimony[] {
  return rows
    .filter(
      (row) =>
        row.status === "approved" &&
        row.consent_read_in_service === true &&
        row.is_read_in_service === false
    )
    .sort(compareCreatedAtAsc);
}

/**
 * Mode 2 (ADR-0005): Manually selected approved testimonies consented for Sunday service reading,
 * explicitly including rows where `consent_publish_online` is `false`.
 */
export function selectManualServiceTestimonies(
  rows: readonly Testimony[],
  selectedIds: ReadonlySet<string> | readonly string[]
): Testimony[] {
  const idSet =
    selectedIds instanceof Set ? selectedIds : new Set(selectedIds);

  return rows
    .filter(
      (row) =>
        idSet.has(row.id) &&
        row.status === "approved" &&
        row.consent_read_in_service === true
    )
    .sort(compareCreatedAtAsc);
}

const lagosFilenameDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Lagos",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const lagosServiceDateFormatter = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/**
 * Formats the deterministic downloadable Pulpit PDF filename in Africa/Lagos calendar date.
 */
export function formatPulpitPdfFilename(date: Date = new Date()): string {
  const datePart = lagosFilenameDateFormatter.format(date);
  return `rccg-mzp-pulpit-testimonies-${datePart}.pdf`;
}

/**
 * Formats a long Sunday service date heading in Africa/Lagos timezone.
 */
export function formatLagosServiceDateLabel(date: Date = new Date()): string {
  return lagosServiceDateFormatter.format(date);
}
