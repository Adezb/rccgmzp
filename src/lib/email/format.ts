import {
  formatAudioDuration,
  type TestimonySubmissionType,
} from "@/lib/validators/testimony-audio";
import {
  BIRTH_MONTHS,
  FIRST_TIMER_AGE_GROUP_LABELS,
  FIRST_TIMER_ENTRY_SOURCES,
  FIRST_TIMER_MARITAL_STATUS_LABELS,
  FIRST_TIMER_VISIT_TYPE_LABELS,
  formatBirthdayLabel,
  formatVisitDate,
  type FirstTimerAgeGroup,
  type FirstTimerEntrySource,
  type FirstTimerMaritalStatus,
  type FirstTimerVisitType,
} from "@/lib/validators/first-timer";

export interface PrayerNotificationInput {
  requester_name: string | null;
  requester_email: string | null;
  requester_phone: string | null;
  is_anonymous: boolean;
  request_body: string;
}

export interface ContactNotificationInput {
  sender_name: string;
  sender_email: string;
  sender_phone: string | null;
  subject: string;
  message_body: string;
}

/**
 * Escapes HTML special characters in user-submitted values before interpolating
 * into HTML notification emails.
 */
export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatEscapedMultiline(input: string): string {
  return escapeHtml(input).replaceAll("\n", "<br />");
}

export interface TestimonyNotificationInput {
  author_name: string;
  author_email: string | null;
  author_phone: string | null;
  category: string;
  title: string;
  body: string | null;
  submission_type: TestimonySubmissionType;
  audio_duration_seconds: number | null;
  audio_public_consent: boolean;
  is_anonymous: boolean;
  consent_read_in_service: boolean;
  consent_publish_online: boolean;
}

export function buildTestimonyNotificationPayload(
  input: TestimonyNotificationInput
): { subject: string; text: string; html: string } {
  const isAudio =
    input.submission_type === "audio" || input.submission_type === "both";
  const formatLabel =
    input.submission_type === "audio"
      ? "Audio Testimony"
      : input.submission_type === "both"
        ? "Voice + Written Testimony"
        : "Written Testimony";
  const tagPrefix =
    input.submission_type === "audio"
      ? "[AUDIO TESTIMONY] "
      : input.submission_type === "both"
        ? "[VOICE + WRITTEN] "
        : "";

  const displayName = input.is_anonymous
    ? `${input.author_name} (Requested Anonymous Publicly)`
    : input.author_name;
  const durationLabel =
    isAudio && input.audio_duration_seconds
      ? formatAudioDuration(input.audio_duration_seconds)
      : "N/A";
  const voiceConsentLabel = isAudio
    ? input.audio_public_consent
      ? "Public Voice Consent (May play publicly after approval)"
      : "Private to pastors (not for public playback)"
    : "Not Applicable";

  const sharingFlags = [
    input.consent_read_in_service ? "Sunday Service Reading" : null,
    input.consent_publish_online ? "Website Publication" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const subject = `${tagPrefix}New Testimony: ${input.title.trim()} — RCCG MZP`;

  const text = [
    "NEW TESTIMONY SUBMISSION — RCCG MOUNT ZION PARISH",
    ...(isAudio
      ? [
          `VOICE RECORDING: ${formatLabel} (${durationLabel})`,
          `Voice Privacy Choice: ${voiceConsentLabel}`,
        ]
      : []),
    "",
    `Format: ${formatLabel}`,
    `Category: ${input.category}`,
    `Headline: ${input.title}`,
    `Submitted By: ${displayName}`,
    `Email: ${input.author_email ?? "Not provided"}`,
    `Phone: ${input.author_phone ?? "Not provided"}`,
    `Sharing Permissions: ${sharingFlags || "None"}`,
    ...(isAudio ? [`Duration: ${durationLabel}`] : []),
    "",
    "Written Note / Testimony:",
    input.body?.trim() || "(No written note provided — listen inside Admin Console.)",
    "",
    "Review & moderate in Admin Console: https://rccgmzp.com/admin/testimonies",
  ].join("\n");

  const audioBanner = isAudio
    ? input.audio_public_consent
      ? `<div style="background: #f3e4b2; border-left: 4px solid #9a7209; padding: 10px 14px; margin-bottom: 14px; font-size: 13px; font-weight: bold; color: #5c4302;">
          ${escapeHtml(formatLabel.toUpperCase())} (${escapeHtml(durationLabel)}) · Public Voice Consent Enabled
        </div>`
      : `<div style="background: #fce8e6; border-left: 4px solid #8b1e2d; padding: 10px 14px; margin-bottom: 14px; font-size: 13px; font-weight: bold; color: #721623;">
          ${escapeHtml(formatLabel.toUpperCase())} (${escapeHtml(durationLabel)}) · Private to pastors (not for public playback)
        </div>`
    : "";

  const rows: Array<[string, string]> = [
    ["Format", formatLabel],
    ["Category", input.category],
    ["Submitted By", displayName],
    ["Email", input.author_email ?? "Not provided"],
    ["Phone", input.author_phone ?? "Not provided"],
    ["Permissions", sharingFlags || "None"],
    ...(isAudio
      ? ([
          ["Audio Duration", durationLabel],
          ["Voice Consent", voiceConsentLabel],
        ] as Array<[string, string]>)
      : []),
  ];

  const rowsHtml = rows
    .map(
      ([label, val]) => `
        <tr>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df; font-weight: bold; width: 155px; background: #faf9f6;">${escapeHtml(label)}</td>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df;">${escapeHtml(val)}</td>
        </tr>`
    )
    .join("");

  const bodyBlock = input.body?.trim()
    ? `<p style="margin: 0; font-size: 14px;">${formatEscapedMultiline(input.body)}</p>`
    : `<p style="margin: 0; font-size: 14px; font-style: italic; color: #475569;">No written note provided. Open the Admin Console to listen securely and add a Pulpit Summary.</p>`;

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0b1d3a; line-height: 1.55; max-width: 640px;">
      <p style="font-size: 12px; font-weight: bold; letter-spacing: 0.08em; text-transform: uppercase; color: #705103; margin: 0 0 8px;">
        Parish Pastorate · Testimony Moderation
      </p>
      <h2 style="margin: 0 0 14px; color: #0b1d3a;">${escapeHtml(input.title)}</h2>
      ${audioBanner}
      <table style="border-collapse: collapse; width: 100%; margin-bottom: 16px; font-size: 14px;">
        ${rowsHtml}
      </table>
      <div style="background: #faf9f6; border-left: 4px solid #c59b27; padding: 14px 16px; margin-bottom: 16px;">
        <p style="margin: 0 0 6px; font-weight: bold; font-size: 13px; color: #16325c;">Written Note / Testimony</p>
        ${bodyBlock}
      </div>
      <p style="margin: 0 0 12px; font-size: 12px; color: #475569;">
        For privacy, voice recordings are never attached or linked directly in email. Sign in to review securely.
      </p>
      <p style="margin: 0; font-size: 13px;">
        <a href="https://rccgmzp.com/admin/testimonies" style="display: inline-block; background: #0b1d3a; color: #ffffff; text-decoration: none; padding: 10px 16px; border-radius: 8px; font-weight: bold;">
          Open Admin Testimonies Console
        </a>
      </p>
    </div>
  `.trim();

  return { subject, text, html };
}

export function buildPrayerNotificationPayload(
  input: PrayerNotificationInput
): { subject: string; text: string; html: string } {
  const displayName = input.is_anonymous
    ? "Anonymous Member"
    : (input.requester_name ?? "Not provided");
  const emailDisplay = input.is_anonymous
    ? "Hidden (Anonymous Request)"
    : (input.requester_email ?? "Not provided");
  const phoneDisplay = input.is_anonymous
    ? "Hidden (Anonymous Request)"
    : (input.requester_phone ?? "Not provided");

  const subject = input.is_anonymous
    ? "New Confidential Prayer Request (Anonymous) — RCCG MZP"
    : `New Confidential Prayer Request from ${displayName} — RCCG MZP`;

  const text = [
    "CONFIDENTIAL PRAYER REQUEST — RCCG MOUNT ZION PARISH",
    "NDPR Confidentiality Notice: Strictly restricted to Parish Pastorate & Prayer Warriors Leadership.",
    "",
    `Submitted By: ${displayName}`,
    `Email: ${emailDisplay}`,
    `Phone: ${phoneDisplay}`,
    "",
    "Prayer Request:",
    input.request_body,
    "",
    "Manage requests in Admin Inbox: https://rccgmzp.com/admin/inbox",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0b1d3a; line-height: 1.6; max-width: 640px;">
      <p style="font-size: 12px; font-weight: bold; letter-spacing: 0.08em; text-transform: uppercase; color: #8b1e2d; margin: 0 0 8px;">
        Confidential Pastoral Care · NDPR Protected
      </p>
      <h2 style="margin: 0 0 16px; color: #0b1d3a;">New Prayer Request Received</h2>
      <table style="border-collapse: collapse; width: 100%; margin-bottom: 16px; font-size: 14px;">
        <tr>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df; font-weight: bold; width: 140px;">Submitted By</td>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df;">${escapeHtml(displayName)}</td>
        </tr>
        <tr>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df; font-weight: bold;">Email</td>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df;">${escapeHtml(emailDisplay)}</td>
        </tr>
        <tr>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df; font-weight: bold;">Phone</td>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df;">${escapeHtml(phoneDisplay)}</td>
        </tr>
      </table>
      <div style="background: #faf9f6; border-left: 4px solid #c59b27; padding: 14px 16px; margin-bottom: 16px;">
        <p style="margin: 0 0 6px; font-weight: bold; font-size: 13px; color: #16325c;">Prayer Point / Message</p>
        <p style="margin: 0; font-size: 14px;">${formatEscapedMultiline(input.request_body)}</p>
      </div>
      <p style="font-size: 12px; color: #475569;">
        Please pray over this request and update its status in the Admin Confidential Inbox (/admin/inbox). Do not forward outside authorised pastoral leadership.
      </p>
    </div>
  `.trim();

  return { subject, text, html };
}

export function buildContactNotificationPayload(
  input: ContactNotificationInput
): { subject: string; text: string; html: string; replyTo: string } {
  const phoneDisplay = input.sender_phone ?? "Not provided";
  const subject = `[Parish Contact] ${input.subject}`;

  const text = [
    "NEW PARISH CONTACT MESSAGE — RCCG MOUNT ZION PARISH",
    "",
    `From: ${input.sender_name} <${input.sender_email}>`,
    `Phone: ${phoneDisplay}`,
    `Subject: ${input.subject}`,
    "",
    "Message:",
    input.message_body,
    "",
    "Manage messages in Admin Inbox: https://rccgmzp.com/admin/inbox",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0b1d3a; line-height: 1.6; max-width: 640px;">
      <p style="font-size: 12px; font-weight: bold; letter-spacing: 0.08em; text-transform: uppercase; color: #705103; margin: 0 0 8px;">
        RCCG Mount Zion Parish · Website Contact
      </p>
      <h2 style="margin: 0 0 16px; color: #0b1d3a;">${escapeHtml(input.subject)}</h2>
      <table style="border-collapse: collapse; width: 100%; margin-bottom: 16px; font-size: 14px;">
        <tr>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df; font-weight: bold; width: 140px;">Name</td>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df;">${escapeHtml(input.sender_name)}</td>
        </tr>
        <tr>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df; font-weight: bold;">Email</td>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df;">${escapeHtml(input.sender_email)}</td>
        </tr>
        <tr>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df; font-weight: bold;">Phone</td>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df;">${escapeHtml(phoneDisplay)}</td>
        </tr>
      </table>
      <div style="background: #faf9f6; border-left: 4px solid #0b1d3a; padding: 14px 16px; margin-bottom: 16px;">
        <p style="margin: 0 0 6px; font-weight: bold; font-size: 13px; color: #16325c;">Message</p>
        <p style="margin: 0; font-size: 14px;">${formatEscapedMultiline(input.message_body)}</p>
      </div>
      <p style="font-size: 12px; color: #475569;">
        You can reply directly to this email or track response status in the Admin Confidential Inbox (/admin/inbox).
      </p>
    </div>
  `.trim();

  return {
    subject,
    text,
    html,
    replyTo: input.sender_email,
  };
}

export interface FirstTimerEmailInput {
  visit_type: FirstTimerVisitType;
  visit_date?: string;
  title: string | null;
  full_name: string;
  phone: string;
  email: string | null;
  birth_month: number | null;
  birth_day: number | null;
  age_group: FirstTimerAgeGroup | null;
  marital_status: FirstTimerMaritalStatus | null;
  occupation: string | null;
  home_address: string | null;
  nearest_bus_stop: string | null;
  time_available_at_home: string | null;
  needs_counseling: boolean;
  is_born_again: boolean | null;
  born_again_when: string | null;
  born_again_where: string | null;
  entry_source?: FirstTimerEntrySource;
}

const SANCTUARY_ADDRESS =
  "45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria";
const SANCTUARY_MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=45+Yetunde+Brown+Street,+Ifako,+Gbagada,+Lagos,+Nigeria";

export function buildFirstTimerWelcomeEmailPayload(input: {
  title: string | null;
  full_name: string;
  visit_type: FirstTimerVisitType;
  needs_counseling: boolean;
}): { subject: string; text: string; html: string } {
  const cleanTitle = input.title?.trim();
  const displayName =
    cleanTitle && cleanTitle !== "Other"
      ? `${cleanTitle} ${input.full_name.trim()}`
      : input.full_name.trim();
  const isConvert =
    input.visit_type === "new_convert" || input.visit_type === "both";

  const subject = "You are welcome in Jesus Name — RCCG Mount Zion Parish";

  const textLines = [
    "YOU ARE WELCOME IN JESUS NAME — JESUS IS LORD!",
    "RCCG Mount Zion Parish (Area 15, Zone 3, LP 44)",
    "",
    `Dear ${displayName},`,
    "",
    isConvert
      ? "Heaven is rejoicing over you! Thank you for worshipping with us at RCCG Mount Zion Parish and for taking the precious step of surrendering your life to Jesus Christ. Our pastors and believers' follow-up team are praying for you and will reach out to walk alongside you."
      : "Thank you for worshipping with us at RCCG Mount Zion Parish! It was a joy having you in God's presence with our parish family. We pray that the grace, peace, and favour of God rest upon you and your household.",
    ...(input.needs_counseling
      ? [
          "",
          "Pastoral Care Note: We received your request to speak with a pastor or counselor, and a member of our pastoral team will reach out to you shortly.",
        ]
      : []),
    "",
    "WORSHIP WITH US AGAIN",
    "- Regular Sundays: 7:30 AM & 9:45 AM (Sunday School 9:00 AM)",
    "- First Sundays: Monthly Thanksgiving Service",
    "- Tuesdays (Wisdom Class / Digging Deep): 6:30 PM",
    "- Thursdays (Prayer & Prophetic Power / Faith Clinic): 6:30 PM",
    "",
    `Sanctuary Address: ${SANCTUARY_ADDRESS}`,
    `Google Maps Directions: ${SANCTUARY_MAPS_URL}`,
    "",
    "STAY CONNECTED",
    "- Digital Bilingual Hymnal (EN/YO, Offline-Ready): https://rccgmzp.com/hymns",
    "- Daily Devotionals & Sermons: https://rccgmzp.com/sermons?segment=daily-devotionals",
    "",
    "With warm Christian love,",
    "Pastorate & Evangelism Follow-Up Team",
    "RCCG Mount Zion Parish · Obadiah 1:17",
  ];

  const convertBlockHtml = isConvert
    ? `<div style="background: #f3e4b2; border-left: 4px solid #9a7209; padding: 14px 16px; margin: 16px 0; border-radius: 0 8px 8px 0;">
        <p style="margin: 0 0 4px; font-weight: bold; font-size: 14px; color: #5c4302;">Welcome to the Family of God</p>
        <p style="margin: 0; font-size: 14px; color: #0b1d3a;">Heaven is rejoicing over your decision to follow Jesus Christ! Our pastors and follow-up team are praying for you and will reach out soon to support your new walk in Christ.</p>
      </div>`
    : "";

  const counselingBlockHtml = input.needs_counseling
    ? `<p style="background: #faf9f6; border: 1px solid #c59b27; border-radius: 8px; padding: 12px 14px; font-size: 13px; color: #16325c; margin: 16px 0;">
        <strong>Pastoral Care Follow-Up:</strong> We noted your request to speak with a pastor or counselor, and our pastoral team will connect with you shortly.
      </p>`
    : "";

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0b1d3a; line-height: 1.6; max-width: 640px; margin: 0 auto; border: 1px solid #d4d8df; border-radius: 12px; overflow: hidden; background: #ffffff;">
      <div style="background: #0b1d3a; color: #ffffff; padding: 24px; border-bottom: 4px solid #c59b27;">
        <p style="margin: 0 0 6px; font-size: 11px; font-weight: bold; letter-spacing: 0.12em; text-transform: uppercase; color: #f3e4b2;">
          RCCG Mount Zion Parish · Gbagada, Lagos
        </p>
        <h1 style="margin: 0; font-size: 24px; line-height: 1.25; color: #ffffff;">
          You Are Welcome in Jesus Name
        </h1>
      </div>

      <div style="padding: 24px;">
        <p style="margin: 0 0 14px; font-size: 15px;">Dear <strong>${escapeHtml(displayName)}</strong>,</p>
        <p style="margin: 0 0 14px; font-size: 14px; color: #16325c;">
          ${
            isConvert
              ? "Thank you for worshipping with us at RCCG Mount Zion Parish. It is our joy to celebrate your decision for Christ with you!"
              : "Thank you for worshipping with us at RCCG Mount Zion Parish! It was a blessing having you in God&rsquo;s presence with our church family. We pray that the grace and peace of the Lord abide richly with you."
          }
        </p>

        ${convertBlockHtml}
        ${counselingBlockHtml}

        <div style="background: #faf9f6; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 18px 0;">
          <h2 style="margin: 0 0 10px; font-size: 16px; color: #0b1d3a;">Our Weekly Worship Schedule</h2>
          <ul style="margin: 0; padding-left: 18px; font-size: 14px; color: #16325c;">
            <li><strong>Regular Sundays:</strong> 7:30 AM &amp; 9:45 AM (Sunday School 9:00 AM)</li>
            <li><strong>First Sundays:</strong> Monthly Thanksgiving Service</li>
            <li><strong>Tuesdays (Wisdom Class):</strong> 6:30 PM</li>
            <li><strong>Thursdays (PPP):</strong> 6:30 PM</li>
          </ul>
          <p style="margin: 12px 0 0; font-size: 13px; color: #475569;">
            <strong>Sanctuary:</strong> ${escapeHtml(SANCTUARY_ADDRESS)}<br />
            <a href="${SANCTUARY_MAPS_URL}" style="color: #0b1d3a; font-weight: bold;">Open Google Maps Directions</a>
          </p>
        </div>

        <p style="margin: 0 0 12px; font-size: 14px; font-weight: bold; color: #0b1d3a;">
          Helpful Parish Resources
        </p>
        <p style="margin: 0 0 20px; font-size: 14px;">
          <a href="https://rccgmzp.com/hymns" style="display: inline-block; background: #0b1d3a; color: #ffffff; text-decoration: none; padding: 10px 16px; border-radius: 8px; font-weight: bold; margin-right: 8px; margin-bottom: 8px;">Open Digital Hymnal</a>
          <a href="https://rccgmzp.com/sermons?segment=daily-devotionals" style="display: inline-block; background: #f3e4b2; color: #0b1d3a; text-decoration: none; padding: 10px 16px; border-radius: 8px; font-weight: bold; margin-bottom: 8px;">Read Daily Devotionals</a>
        </p>

        <p style="margin: 0; font-size: 13px; color: #475569;">
          Jesus is Lord!<br />
          <strong>Pastorate &amp; Evangelism Follow-Up Team</strong> · RCCG Mount Zion Parish
        </p>
      </div>
    </div>
  `.trim();

  return {
    subject,
    text: textLines.join("\n"),
    html,
  };
}

export function buildFirstTimerPastorAlertPayload(
  input: FirstTimerEmailInput
): { subject: string; text: string; html: string } {
  const isConvert =
    input.visit_type === "new_convert" || input.visit_type === "both";
  const tags: string[] = [];
  if (input.needs_counseling) tags.push("[NEEDS COUNSELING]");
  if (isConvert) tags.push("[NEW CONVERT]");
  const tagPrefix = tags.length > 0 ? `${tags.join(" ")} ` : "";

  const cleanTitle = input.title?.trim();
  const displayName =
    cleanTitle && cleanTitle !== "Other"
      ? `${cleanTitle} ${input.full_name.trim()}`
      : input.full_name.trim();

  const visitTypeLabel = FIRST_TIMER_VISIT_TYPE_LABELS[input.visit_type];
  const birthdayLabel =
    formatBirthdayLabel(input.birth_month, input.birth_day) ??
    (input.birth_month
      ? BIRTH_MONTHS.find((m) => m.value === input.birth_month)?.label ??
        "Not provided"
      : "Not provided");
  const ageGroupLabel = input.age_group
    ? FIRST_TIMER_AGE_GROUP_LABELS[input.age_group]
    : "Not provided";
  const maritalLabel = input.marital_status
    ? FIRST_TIMER_MARITAL_STATUS_LABELS[input.marital_status]
    : "Not provided";
  const bornAgainLabel =
    input.is_born_again === true
      ? `Yes${input.born_again_when ? ` (${input.born_again_when})` : ""}${
          input.born_again_where ? ` at ${input.born_again_where}` : ""
        }`
      : input.is_born_again === false
        ? "No"
        : "Not specified";
  const sourceLabel =
    input.entry_source === FIRST_TIMER_ENTRY_SOURCES[1]
      ? "Paper Card"
      : "Digital Welcome Card (/welcome)";

  const subject = `${tagPrefix}New Welcome Card: ${input.full_name.trim()} — RCCG MZP`;

  const text = [
    "NEW FIRST-TIMER / NEW CONVERT CARD — RCCG MOUNT ZION PARISH",
    ...(input.needs_counseling
      ? ["URGENT: Requested Pastoral Counseling!"]
      : []),
    ...(isConvert ? ["HIGHLIGHT: New Convert Decision!"] : []),
    "",
    `Visit Type: ${visitTypeLabel}`,
    `Visit Date: ${input.visit_date ? formatVisitDate(input.visit_date) : "Today (WAT)"}`,
    `Name: ${displayName}`,
    `Phone: ${input.phone}`,
    `Email: ${input.email ?? "Not provided"}`,
    `Birthday: ${birthdayLabel}`,
    `Age Group: ${ageGroupLabel}`,
    `Marital Status: ${maritalLabel}`,
    `Occupation: ${input.occupation ?? "Not provided"}`,
    `Home Address: ${input.home_address ?? "Not provided"}`,
    `Nearest Bus Stop: ${input.nearest_bus_stop ?? "Not provided"}`,
    `Best Time at Home: ${input.time_available_at_home ?? "Not provided"}`,
    `Needs Counseling: ${input.needs_counseling ? "YES" : "No"}`,
    `Born Again: ${bornAgainLabel}`,
    `Source: ${sourceLabel}`,
    "",
    "Follow up in Admin Console: https://rccgmzp.com/admin/first-timers",
  ].join("\n");

  const rows: Array<[string, string]> = [
    ["Visit Type", visitTypeLabel],
    [
      "Visit Date",
      input.visit_date ? formatVisitDate(input.visit_date) : "Today (WAT)",
    ],
    ["Name", displayName],
    ["Phone", input.phone],
    ["Email", input.email ?? "Not provided"],
    ["Birthday", birthdayLabel],
    ["Age Group", ageGroupLabel],
    ["Marital Status", maritalLabel],
    ["Occupation", input.occupation ?? "Not provided"],
    ["Home Address", input.home_address ?? "Not provided"],
    ["Nearest Bus Stop", input.nearest_bus_stop ?? "Not provided"],
    ["Time at Home", input.time_available_at_home ?? "Not provided"],
    ["Needs Counseling", input.needs_counseling ? "YES — Follow Up Priority" : "No"],
    ["Born Again", bornAgainLabel],
    ["Entry Source", sourceLabel],
  ];

  const rowsHtml = rows
    .map(
      ([label, val]) => `
        <tr>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df; font-weight: bold; width: 155px; background: #faf9f6;">${escapeHtml(label)}</td>
          <td style="padding: 6px 10px; border: 1px solid #d4d8df;">${escapeHtml(val)}</td>
        </tr>`
    )
    .join("");

  const counselingBanner = input.needs_counseling
    ? `<div style="background: #fce8e6; border-left: 4px solid #8b1e2d; padding: 10px 14px; margin-bottom: 14px; font-size: 13px; font-weight: bold; color: #721623;">
        NEEDS COUNSELING: Visitor asked to speak with a Pastor or Counselor.
      </div>`
    : "";

  const convertBanner = isConvert
    ? `<div style="background: #f3e4b2; border-left: 4px solid #9a7209; padding: 10px 14px; margin-bottom: 14px; font-size: 13px; font-weight: bold; color: #5c4302;">
        NEW CONVERT: Celebrate and initiate discipleship follow-up.
      </div>`
    : "";

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0b1d3a; line-height: 1.55; max-width: 640px;">
      <p style="font-size: 12px; font-weight: bold; letter-spacing: 0.08em; text-transform: uppercase; color: #705103; margin: 0 0 8px;">
        Evangelism &amp; Follow-Up · NDPR Protected
      </p>
      <h2 style="margin: 0 0 14px; color: #0b1d3a;">New Welcome Card Received</h2>
      ${counselingBanner}
      ${convertBanner}
      <table style="border-collapse: collapse; width: 100%; margin-bottom: 16px; font-size: 14px;">
        ${rowsHtml}
      </table>
      <p style="margin: 0; font-size: 13px;">
        <a href="https://rccgmzp.com/admin/first-timers" style="display: inline-block; background: #0b1d3a; color: #ffffff; text-decoration: none; padding: 10px 16px; border-radius: 8px; font-weight: bold;">
          Open Admin First-Timers Console
        </a>
      </p>
    </div>
  `.trim();

  return { subject, text, html };
}
