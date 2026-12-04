import { z } from "zod";

export const PRAYER_REQUEST_STATUSES = ["new", "prayed_for", "archived"] as const;
export type PrayerRequestStatus = (typeof PRAYER_REQUEST_STATUSES)[number];

export const CONTACT_MESSAGE_STATUSES = ["new", "replied", "archived"] as const;
export type ContactMessageStatus = (typeof CONTACT_MESSAGE_STATUSES)[number];

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength, `Must not exceed ${maxLength} characters.`)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null));

const optionalEmailField = z
  .string()
  .trim()
  .max(160, "Email address must not exceed 160 characters.")
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) => value === null || z.string().email().safeParse(value).success,
    { message: "Please provide a valid email address." }
  );

export const prayerRequestFormSchema = z
  .object({
    is_anonymous: z.boolean().default(false),
    requester_name: optionalTrimmedString(120),
    requester_email: optionalEmailField,
    requester_phone: optionalTrimmedString(40),
    request_body: z
      .string()
      .trim()
      .min(10, "Please share your prayer request (at least 10 characters).")
      .max(4000, "Prayer request must not exceed 4,000 characters."),
  })
  .transform((data) =>
    data.is_anonymous
      ? {
          ...data,
          requester_name: null,
          requester_email: null,
          requester_phone: null,
        }
      : data
  );

export type PrayerRequestFormValues = z.infer<typeof prayerRequestFormSchema>;

export const contactMessageFormSchema = z.object({
  sender_name: z
    .string()
    .trim()
    .min(2, "Please enter your name (at least 2 characters).")
    .max(120, "Name must not exceed 120 characters."),
  sender_email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .max(160, "Email address must not exceed 160 characters.")
    .email("Please enter a valid email address."),
  sender_phone: optionalTrimmedString(40),
  subject: z
    .string()
    .trim()
    .min(3, "Please enter a brief subject (at least 3 characters).")
    .max(150, "Subject must not exceed 150 characters."),
  message_body: z
    .string()
    .trim()
    .min(10, "Please enter your message (at least 10 characters).")
    .max(4000, "Message must not exceed 4,000 characters."),
});

export type ContactMessageFormValues = z.infer<typeof contactMessageFormSchema>;

const lagosTimestampFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Lagos",
});

export function formatLagosPastoralTimestamp(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return `${lagosTimestampFormatter.format(parsed)} WAT`;
}
