import { z } from "zod";

export const FIRST_TIMER_VISIT_TYPES = [
  "first_timer",
  "new_convert",
  "both",
] as const;
export type FirstTimerVisitType = (typeof FIRST_TIMER_VISIT_TYPES)[number];

export const FIRST_TIMER_VISIT_TYPE_LABELS: Record<FirstTimerVisitType, string> = {
  first_timer: "First-Time Worshipper",
  new_convert: "New Convert",
  both: "First-Timer & New Convert",
};

export const FIRST_TIMER_TITLES = [
  "Mr.",
  "Mrs.",
  "Miss",
  "Dr.",
  "Pastor",
  "Other",
] as const;
export type FirstTimerTitle = (typeof FIRST_TIMER_TITLES)[number];

export const FIRST_TIMER_AGE_GROUPS = [
  "under_15",
  "15_20",
  "21_30",
  "above_30",
] as const;
export type FirstTimerAgeGroup = (typeof FIRST_TIMER_AGE_GROUPS)[number];

export const FIRST_TIMER_AGE_GROUP_LABELS: Record<FirstTimerAgeGroup, string> = {
  under_15: "Under 15",
  "15_20": "15–20",
  "21_30": "21–30",
  above_30: "Above 30",
};

export const FIRST_TIMER_MARITAL_STATUSES = [
  "single",
  "married",
  "widowed",
  "prefer_not_to_say",
] as const;
export type FirstTimerMaritalStatus =
  (typeof FIRST_TIMER_MARITAL_STATUSES)[number];

export const FIRST_TIMER_MARITAL_STATUS_LABELS: Record<
  FirstTimerMaritalStatus,
  string
> = {
  single: "Single",
  married: "Married",
  widowed: "Widowed",
  prefer_not_to_say: "Prefer not to say",
};

export const FIRST_TIMER_ENTRY_SOURCES = ["web_qr", "paper_card"] as const;
export type FirstTimerEntrySource = (typeof FIRST_TIMER_ENTRY_SOURCES)[number];

export const FIRST_TIMER_FOLLOW_UP_STATUSES = [
  "new",
  "contacted",
  "integrated",
] as const;
export type FirstTimerFollowUpStatus =
  (typeof FIRST_TIMER_FOLLOW_UP_STATUSES)[number];

export const FIRST_TIMER_FOLLOW_UP_STATUS_LABELS: Record<
  FirstTimerFollowUpStatus,
  string
> = {
  new: "New",
  contacted: "Contacted",
  integrated: "Integrated",
};

export const BIRTH_MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
] as const;

export function getMaxDaysForMonth(month: number | null | undefined): number {
  if (month === 2) return 29;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

export function isValidMonthDay(month: number, day: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= getMaxDaysForMonth(month);
}

export function formatBirthdayLabel(
  birthMonth: number | null,
  birthDay: number | null
): string | null {
  if (birthMonth == null || birthDay == null) return null;
  if (!isValidMonthDay(birthMonth, birthDay)) return null;
  const monthEntry = BIRTH_MONTHS.find((m) => m.value === birthMonth);
  return monthEntry ? `${birthDay} ${monthEntry.label}` : null;
}

export function getCurrentLagosDateInfo(now: Date = new Date()): {
  isoDate: string;
  month: number;
  day: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const monthStr = parts.find((p) => p.type === "month")?.value ?? "01";
  const dayStr = parts.find((p) => p.type === "day")?.value ?? "01";

  return {
    isoDate: `${year}-${monthStr}-${dayStr}`,
    month: Number.parseInt(monthStr, 10),
    day: Number.parseInt(dayStr, 10),
  };
}

const lagosDateFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium",
  timeZone: "Africa/Lagos",
});

export function formatVisitDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  const parsed = new Date(`${dateStr.trim()}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return lagosDateFormatter.format(parsed);
}

function optionalTrimmedString(maxLength: number, label: string) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      if (typeof value !== "string") return null;
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .pipe(
      z
        .string()
        .max(maxLength, `${label} must not exceed ${maxLength} characters.`)
        .nullable()
    );
}

function optionalEnumField<T extends readonly [string, ...string[]]>(
  values: T,
  label: string
) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      if (typeof value !== "string") return null;
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .pipe(
      z
        .enum(values, {
          errorMap: () => ({ message: `Please select a valid ${label}.` }),
        })
        .nullable()
    );
}

const optionalEmailField = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .pipe(
    z
      .string()
      .max(160, "Email address must not exceed 160 characters.")
      .email("Please provide a valid email address.")
      .nullable()
  );

function optionalIntField(min: number, max: number, label: string) {
  return z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((value, ctx) => {
      if (value == null) return null;
      if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) return null;
        if (!/^\d+$/.test(trimmed)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${label} must be a whole number.`,
          });
          return z.NEVER;
        }
        return Number.parseInt(trimmed, 10);
      }
      if (!Number.isInteger(value)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} must be a whole number.`,
        });
        return z.NEVER;
      }
      return value;
    })
    .pipe(
      z
        .number()
        .int()
        .min(min, `${label} must be between ${min} and ${max}.`)
        .max(max, `${label} must be between ${min} and ${max}.`)
        .nullable()
    );
}

const bornAgainSelectionField = z
  .union([z.boolean(), z.string(), z.null(), z.undefined()])
  .transform((value, ctx) => {
    if (value == null) return null;
    if (typeof value === "boolean") return value;
    const trimmed = value.trim().toLowerCase();
    if (!trimmed || trimmed === "prefer_not_to_say") return null;
    if (trimmed === "yes" || trimmed === "true") return true;
    if (trimmed === "no" || trimmed === "false") return false;
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Please select a valid option.",
    });
    return z.NEVER;
  });

const firstTimerBaseFields = z.object({
  visit_type: z.enum(FIRST_TIMER_VISIT_TYPES, {
    errorMap: () => ({
      message:
        "Please select whether you are a First-Time Worshipper, New Convert, or Both.",
    }),
  }),
  title: optionalEnumField(FIRST_TIMER_TITLES, "title"),
  full_name: z
    .string({ required_error: "Please enter your full name." })
    .trim()
    .min(2, "Please enter your full name (at least 2 characters).")
    .max(120, "Full name must not exceed 120 characters."),
  phone: z
    .string({ required_error: "Please enter your phone number." })
    .trim()
    .min(7, "Please enter your phone number (at least 7 digits).")
    .max(30, "Phone number must not exceed 30 characters.")
    .refine((value) => value.replace(/\D/g, "").length >= 7, {
      message: "Please enter a phone number with at least 7 digits.",
    }),
  email: optionalEmailField,
  birth_month: optionalIntField(1, 12, "Birth month"),
  birth_day: optionalIntField(1, 31, "Birth day"),
  age_group: optionalEnumField(FIRST_TIMER_AGE_GROUPS, "age group"),
  marital_status: optionalEnumField(
    FIRST_TIMER_MARITAL_STATUSES,
    "marital status"
  ),
  occupation: optionalTrimmedString(120, "Occupation"),
  home_address: optionalTrimmedString(300, "Home address"),
  nearest_bus_stop: optionalTrimmedString(150, "Nearest bus stop"),
  time_available_at_home: optionalTrimmedString(
    120,
    "Best time available at home"
  ),
  needs_counseling: z.boolean().default(false),
  is_born_again: bornAgainSelectionField,
  born_again_when: optionalTrimmedString(120, "When you gave your life to Christ"),
  born_again_where: optionalTrimmedString(
    160,
    "Where you gave your life to Christ"
  ),
});

function validateBirthdayPair(
  data: { birth_month: number | null; birth_day: number | null },
  ctx: z.RefinementCtx
) {
  if (data.birth_month == null && data.birth_day == null) return;

  if (data.birth_month == null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["birth_month"],
      message: "Please select your birth month alongside the day.",
    });
    return;
  }

  if (data.birth_day == null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["birth_day"],
      message: "Please select your birth day alongside the month.",
    });
    return;
  }

  if (!isValidMonthDay(data.birth_month, data.birth_day)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["birth_day"],
      message: "Please choose a valid day for the selected birth month.",
    });
  }
}

export const publicFirstTimerSchema = firstTimerBaseFields
  .superRefine(validateBirthdayPair)
  .transform((data) =>
    data.is_born_again === true
      ? data
      : {
          ...data,
          born_again_when: null,
          born_again_where: null,
        }
  );

export type PublicFirstTimerValues = z.infer<typeof publicFirstTimerSchema>;

function isValidIsoDateString(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export const paperCardFirstTimerSchema = firstTimerBaseFields
  .extend({
    visit_date: z
      .string({ required_error: "Visit date is required." })
      .trim()
      .refine(isValidIsoDateString, {
        message: "Please enter a valid visit date (YYYY-MM-DD).",
      }),
    follow_up_notes: optionalTrimmedString(2000, "Follow-up notes"),
    send_welcome_email: z.boolean().default(false),
  })
  .superRefine(validateBirthdayPair)
  .transform((data) =>
    data.is_born_again === true
      ? data
      : {
          ...data,
          born_again_when: null,
          born_again_where: null,
        }
  );

export type PaperCardFirstTimerValues = z.infer<typeof paperCardFirstTimerSchema>;

export const firstTimerStatusSchema = z.enum(FIRST_TIMER_FOLLOW_UP_STATUSES);

export const firstTimerNotesSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .pipe(
    z
      .string()
      .max(2000, "Follow-up notes must not exceed 2,000 characters.")
      .nullable()
  );
