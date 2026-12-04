import { z } from "zod";

/**
 * Canonical testimony categories enforced by Postgres CHECK constraint in 0001_initial_schema.sql.
 */
export const TESTIMONY_CATEGORIES = [
  "Healing",
  "Provision",
  "Deliverance",
  "Career & Academics",
  "Family & Marriage",
  "Salvation",
  "Thanksgiving",
] as const;

export type TestimonyCategory = (typeof TESTIMONY_CATEGORIES)[number];

export function isTestimonyCategory(value: string): value is TestimonyCategory {
  return (TESTIMONY_CATEGORIES as readonly string[]).includes(value);
}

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

export const testimonyFormSchema = z
  .object({
    author_name: z
      .string()
      .trim()
      .min(2, "Please provide your name (at least 2 characters).")
      .max(120, "Name must not exceed 120 characters."),
    author_email: optionalEmailField,
    author_phone: optionalTrimmedString(40),
    category: z.enum(TESTIMONY_CATEGORIES, {
      errorMap: () => ({ message: "Please choose a testimony category." }),
    }),
    title: z
      .string()
      .trim()
      .min(4, "Please add a short testimony headline (at least 4 characters).")
      .max(140, "Headline must not exceed 140 characters."),
    body: z
      .string()
      .trim()
      .min(20, "Please share a bit more detail (at least 20 characters).")
      .max(4000, "Testimony text must not exceed 4,000 characters."),
    is_anonymous: z.boolean().default(false),
    consent_read_in_service: z.boolean().default(false),
    consent_publish_online: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (!data.consent_read_in_service && !data.consent_publish_online) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["consent_read_in_service"],
        message:
          "Please select at least one permission (Sunday service reading or online publication).",
      });
    }
  });

export type TestimonyFormValues = z.infer<typeof testimonyFormSchema>;

const lagosDateFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "long",
  timeZone: "Africa/Lagos",
});

export function formatLagosTestimonyDate(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return lagosDateFormatter.format(parsed);
}
