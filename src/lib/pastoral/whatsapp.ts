import type { FirstTimerVisitType } from "@/lib/validators/first-timer";

/**
 * Normalizes Nigerian local mobile numbers (`080...`, `081...`, `070...`, `090...`,
 * `091...`), missing-zero numbers (`803...`), `+2340...` double-zero typos, and
 * international E.164 numbers into bare WhatsApp-compatible digits (`234...`).
 * Returns `null` when the phone number cannot be safely formatted for `wa.me`.
 */
export function normalizeNigeriaPhoneForWhatsApp(
  rawPhone: string | null | undefined
): string | null {
  if (typeof rawPhone !== "string") return null;

  let cleaned = rawPhone
    .trim()
    .replace(/^whatsapp:/i, "")
    .replace(/[\s().-]/g, "");

  if (!cleaned) return null;

  if (cleaned.startsWith("00")) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  if (!/^\+?\d+$/.test(cleaned)) {
    return null;
  }

  const hasPlusPrefix = cleaned.startsWith("+");
  let digits = hasPlusPrefix ? cleaned.slice(1) : cleaned;

  // Correct common Nigerian typo where callers include local '0' after '+234' (e.g. +2340803...)
  if (/^2340[789]\d{9}$/.test(digits)) {
    digits = `234${digits.slice(4)}`;
  } else if (/^0[789]\d{9}$/.test(digits)) {
    digits = `234${digits.slice(1)}`;
  } else if (!hasPlusPrefix && /^[789]\d{9}$/.test(digits)) {
    digits = `234${digits}`;
  } else if (!hasPlusPrefix && digits.startsWith("0")) {
    // Reject ambiguous 0-prefixed non-mobile national digits without a country code
    return null;
  }

  if (digits.length < 7 || digits.length > 15) {
    return null;
  }

  return digits;
}

export function buildNigeriaWhatsAppUrl(options: {
  fullName: string;
  title?: string | null;
  phone: string;
  visitType: FirstTimerVisitType;
}): string | null {
  const digits = normalizeNigeriaPhoneForWhatsApp(options.phone);
  if (!digits) return null;

  const trimmedName = options.fullName.trim();
  const trimmedTitle = options.title?.trim();
  const greetingName =
    trimmedTitle && trimmedTitle !== "Other"
      ? `${trimmedTitle} ${trimmedName}`
      : trimmedName;

  const isConvert =
    options.visitType === "new_convert" || options.visitType === "both";

  const message = isConvert
    ? `Calvary greetings ${greetingName}! This is RCCG Mount Zion Parish, Gbagada. We rejoice with you on your decision to follow Jesus Christ and welcome you into God's family. Our pastors and follow-up team are praying with you and would love to support your walk in faith. God bless you richly!`
    : `Calvary greetings ${greetingName}! Thank you for worshipping with us at RCCG Mount Zion Parish, 45 Yetunde Brown Street, Ifako, Gbagada. You are welcome in Jesus Name! We pray God's favour over your week and look forward to worshipping with you again (Sundays 7:30 AM & 9:45 AM; Tue & Thu 6:30 PM).`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildTelHref(rawPhone: string | null | undefined): string | null {
  if (typeof rawPhone !== "string") return null;
  const cleaned = rawPhone.trim().replace(/[\s().-]/g, "");
  if (!cleaned || !/^\+?\d{7,16}$/.test(cleaned)) {
    return null;
  }
  return `tel:${cleaned}`;
}
