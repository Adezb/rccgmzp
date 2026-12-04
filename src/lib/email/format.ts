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
