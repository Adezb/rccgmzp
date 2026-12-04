import { z } from "zod";

export const GALLERY_CATEGORIES = [
  "Worship",
  "Zion Basilica",
  "Youth & Children",
  "Outreach",
  "Fellowship",
  "Special Events",
] as const;

const optionalCaption = z.preprocess((val) => {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}, z.string().max(300, "Caption cannot exceed 300 characters.").nullable());

export const galleryItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Photo title must be at least 2 characters.")
    .max(140, "Photo title cannot exceed 140 characters."),
  caption: optionalCaption,
  category: z
    .string()
    .trim()
    .min(2, "Category is required.")
    .max(60, "Category cannot exceed 60 characters.")
    .default("Worship"),
  image_url: z
    .string()
    .trim()
    .refine(
      (val) => {
        try {
          const u = new URL(val);
          return u.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Please upload a compressed gallery photo first." }
    ),
  display_order: z.coerce
    .number()
    .int("Display order must be a whole number.")
    .min(0, "Display order cannot be negative.")
    .max(9999, "Display order cannot exceed 9999.")
    .default(0),
  is_published: z.boolean().default(true),
});

export type GalleryItemValues = z.infer<typeof galleryItemSchema>;
