import { formatLagosEventDateTime } from "@/lib/validators/event";

export const PUSH_TOPICS = [
  "daily_devotional",
  "sermons",
  "events",
  "announcements",
] as const;

export type PushTopic = (typeof PUSH_TOPICS)[number];
export type PushAudience = "all" | PushTopic;

export type PushTopicTag =
  | "topic_daily_devotional"
  | "topic_sermons"
  | "topic_events"
  | "topic_announcements";

export type PushTopicPreferences = Record<PushTopicTag, boolean>;

export interface PushTopicDefinition {
  topic: PushTopic;
  tag: PushTopicTag;
  label: string;
  shortLabel: string;
  description: string;
}

export const PUSH_TOPIC_DEFINITIONS: readonly PushTopicDefinition[] = [
  {
    topic: "daily_devotional",
    tag: "topic_daily_devotional",
    label: "Daily Devotionals",
    shortLabel: "Daily Devotionals",
    description: "Open Heavens reflections & daily memory verse reminders",
  },
  {
    topic: "sermons",
    tag: "topic_sermons",
    label: "Sermons & Weekly Services",
    shortLabel: "Sermons",
    description: "Sunday teachings, Wisdom Class & Thursday PPP study notes",
  },
  {
    topic: "events",
    tag: "topic_events",
    label: "Upcoming Parish Events",
    shortLabel: "Events",
    description: "Thanksgiving services, conventions & special parish programmes",
  },
  {
    topic: "announcements",
    tag: "topic_announcements",
    label: "Parish Announcements",
    shortLabel: "Announcements",
    description: "Important service updates & timely parish alerts",
  },
] as const;

export const PUSH_AUDIENCE_OPTIONS: ReadonlyArray<{
  value: PushAudience;
  label: string;
  description: string;
}> = [
  {
    value: "all",
    label: "All Subscribers",
    description: "Broadcast to every active subscriber in Total Subscriptions",
  },
  ...PUSH_TOPIC_DEFINITIONS.map((def) => ({
    value: def.topic as PushAudience,
    label: def.label,
    description: def.description,
  })),
];

export const DEFAULT_PUSH_TOPIC_PREFERENCES: PushTopicPreferences = {
  topic_daily_devotional: true,
  topic_sermons: true,
  topic_events: true,
  topic_announcements: true,
};

export const TOPIC_TO_TAG: Record<PushTopic, PushTopicTag> = {
  daily_devotional: "topic_daily_devotional",
  sermons: "topic_sermons",
  events: "topic_events",
  announcements: "topic_announcements",
};

export function topicToTag(topic: PushTopic): PushTopicTag {
  return TOPIC_TO_TAG[topic];
}

export function getAudienceLabel(audience: string): string {
  const match = PUSH_AUDIENCE_OPTIONS.find((item) => item.value === audience);
  return match?.label ?? audience;
}

export function serializeTopicPreferences(
  prefs: PushTopicPreferences
): Record<PushTopicTag, "1" | "0"> {
  return {
    topic_daily_devotional: prefs.topic_daily_devotional ? "1" : "0",
    topic_sermons: prefs.topic_sermons ? "1" : "0",
    topic_events: prefs.topic_events ? "1" : "0",
    topic_announcements: prefs.topic_announcements ? "1" : "0",
  };
}

export interface BroadcastPreset {
  id: string;
  label: string;
  topic: PushAudience;
  title: string;
  body: string;
  targetPath: string;
}

export const BROADCAST_PRESETS: readonly BroadcastPreset[] = [
  {
    id: "sunday-service",
    label: "Sunday Service Reminder",
    topic: "announcements",
    title: "Sunday Worship at Mount Zion Parish",
    body: "Join us this Sunday at 7:30 AM or 9:45 AM (Sunday School 9:00 AM) at 45 Yetunde Brown Street, Gbagada.",
    targetPath: "/",
  },
  {
    id: "tuesday-wisdom",
    label: "Tuesday Wisdom Class (6:30 PM)",
    topic: "announcements",
    title: "Tuesday Wisdom Class · 6:30 PM",
    body: "Dig into the Word with us tonight at 6:30 PM. Come expectant for wisdom, clarity, and fellowship.",
    targetPath: "/sermons?segment=weekly-devotionals",
  },
  {
    id: "thursday-ppp",
    label: "Thursday PPP (6:30 PM)",
    topic: "announcements",
    title: "Thursday Prayer, Praise & Power · 6:30 PM",
    body: "Gather with the Mount Zion family at 6:30 PM for intense prayer, praise, and spiritual renewal.",
    targetPath: "/prayer-request",
  },
  {
    id: "daily-devotional",
    label: "Today's Daily Devotional",
    topic: "daily_devotional",
    title: "Today's Open Heavens Devotional",
    body: "Start your morning in God's Word. Read today's daily devotional and memory verse on rccgmzp.com.",
    targetPath: "/sermons?segment=daily-devotionals",
  },
] as const;

export const CURATED_PUSH_PATHS: ReadonlyArray<{
  label: string;
  value: string;
}> = [
  { label: "Home Page (/)", value: "/" },
  {
    label: "Daily Devotionals (/sermons?segment=daily-devotionals)",
    value: "/sermons?segment=daily-devotionals",
  },
  {
    label: "Weekly Services (/sermons?segment=weekly-devotionals)",
    value: "/sermons?segment=weekly-devotionals",
  },
  { label: "Word & Sermons Hub (/sermons)", value: "/sermons" },
  { label: "Offline Hymnal (/hymns)", value: "/hymns" },
  { label: "Parish Events (/events)", value: "/events" },
  { label: "Online Giving (/give)", value: "/give" },
  { label: "Prayer Request (/prayer-request)", value: "/prayer-request" },
] as const;

export const PUSH_TITLE_MAX_LENGTH = 65;
export const PUSH_BODY_MAX_LENGTH = 180;

export function truncatePushText(text: string, maxLength: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function mapSegmentSlugToPushTopic(
  segmentSlug: string | null | undefined
): PushTopic {
  return segmentSlug === "daily-devotionals" ? "daily_devotional" : "sermons";
}

export interface SermonPushDraftInput {
  segmentSlug?: string | null;
  title: string;
  preacher: string;
  scriptureReference?: string | null;
  memoryVerse?: string | null;
  devotionalText?: string | null;
  slug: string;
}

export interface ComposedPushDraft {
  topic: PushTopic;
  title: string;
  body: string;
  targetPath: string;
}

export function composeSermonPushDraft(
  input: SermonPushDraftInput
): ComposedPushDraft {
  const topic = mapSegmentSlugToPushTopic(input.segmentSlug);
  const rawTitle = input.title.trim() || "New Parish Word";
  const prefix =
    topic === "daily_devotional" ? "Daily Devotional: " : "New Message: ";
  const title = truncatePushText(
    rawTitle.length + prefix.length <= PUSH_TITLE_MAX_LENGTH
      ? `${prefix}${rawTitle}`
      : rawTitle,
    PUSH_TITLE_MAX_LENGTH
  );

  const memory = input.memoryVerse?.trim();
  const scripture = input.scriptureReference?.trim();
  const preacher = input.preacher.trim();
  const plainText = input.devotionalText?.trim();

  let rawBody = "";
  if (memory) {
    rawBody = memory;
  } else if (preacher && scripture) {
    rawBody = `${preacher} · ${scripture}${plainText ? ` — ${plainText}` : ""}`;
  } else if (plainText) {
    rawBody = plainText;
  } else {
    rawBody = preacher
      ? `Read the latest teaching from ${preacher} at RCCG Mount Zion Parish.`
      : "Read the latest teaching at RCCG Mount Zion Parish.";
  }

  const safeSlug = input.slug.trim();
  const targetPath = safeSlug ? `/sermons/${safeSlug}` : "/sermons";

  return {
    topic,
    title,
    body: truncatePushText(rawBody, PUSH_BODY_MAX_LENGTH),
    targetPath,
  };
}

export interface EventPushDraftInput {
  title: string;
  theme?: string | null;
  startAtIso?: string | null;
  location?: string | null;
}

export function composeEventPushDraft(
  input: EventPushDraftInput
): ComposedPushDraft {
  const rawTitle = input.title.trim() || "Upcoming Parish Programme";
  const title = truncatePushText(rawTitle, PUSH_TITLE_MAX_LENGTH);

  const parts: string[] = [];
  if (input.startAtIso?.trim()) {
    parts.push(formatLagosEventDateTime(input.startAtIso.trim()));
  }
  if (input.theme?.trim()) {
    parts.push(`Theme: ${input.theme.trim()}`);
  } else if (input.location?.trim()) {
    parts.push(input.location.trim());
  }

  const rawBody =
    parts.length > 0
      ? parts.join(" · ")
      : "Join us at RCCG Mount Zion Parish, 45 Yetunde Brown Street, Gbagada.";

  return {
    topic: "events",
    title,
    body: truncatePushText(rawBody, PUSH_BODY_MAX_LENGTH),
    targetPath: "/events",
  };
}
