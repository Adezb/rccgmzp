"use server";

import { revalidatePath } from "next/cache";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { extractStorageObjectPath } from "@/lib/media/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { galleryItemSchema } from "@/lib/validators/gallery";

export interface GalleryActionState {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

export async function createGalleryItemAction(
  _prevState: GalleryActionState,
  formData: FormData
): Promise<GalleryActionState> {
  const admin = await requireActiveAdmin();

  const parsed = galleryItemSchema.safeParse({
    title: formData.get("title"),
    caption: formData.get("caption"),
    category: formData.get("category"),
    image_url: formData.get("image_url"),
    display_order: formData.get("display_order") ?? 0,
    is_published: formData.get("is_published") === "on",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted gallery fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("gallery_items").insert({
    title: parsed.data.title,
    caption: parsed.data.caption,
    category: parsed.data.category,
    image_url: parsed.data.image_url,
    display_order: parsed.data.display_order,
    is_published: parsed.data.is_published,
    created_by: admin.id,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Could not save gallery item.",
    };
  }

  revalidatePath("/about");
  revalidatePath("/admin");
  revalidatePath("/admin/gallery");

  return {
    ok: true,
    message: "Photo added to the parish gallery.",
  };
}

export async function updateGalleryItemAction(formData: FormData): Promise<void> {
  await requireActiveAdmin();
  const id = formData.get("id");
  const imageUrl = formData.get("image_url");
  if (typeof id !== "string" || !id || typeof imageUrl !== "string") return;

  const parsed = galleryItemSchema.safeParse({
    title: formData.get("title"),
    caption: formData.get("caption"),
    category: formData.get("category"),
    image_url: imageUrl,
    display_order: formData.get("display_order") ?? 0,
    is_published: formData.get("is_published") === "on",
  });

  if (!parsed.success) return;

  const supabase = await createSupabaseServerClient();
  await supabase
    .from("gallery_items")
    .update({
      title: parsed.data.title,
      caption: parsed.data.caption,
      category: parsed.data.category,
      display_order: parsed.data.display_order,
      is_published: parsed.data.is_published,
    })
    .eq("id", id);

  revalidatePath("/about");
  revalidatePath("/admin");
  revalidatePath("/admin/gallery");
}

export async function toggleGalleryPublishAction(formData: FormData): Promise<void> {
  await requireActiveAdmin();
  const id = formData.get("id");
  const nextPublished = formData.get("nextPublished") === "true";
  if (typeof id !== "string" || !id) return;

  const supabase = await createSupabaseServerClient();
  await supabase
    .from("gallery_items")
    .update({ is_published: nextPublished })
    .eq("id", id);

  revalidatePath("/about");
  revalidatePath("/admin");
  revalidatePath("/admin/gallery");
}

export async function deleteGalleryItemAction(formData: FormData): Promise<void> {
  await requireActiveAdmin();
  const id = formData.get("id");
  if (typeof id !== "string" || !id) return;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("gallery_items")
    .select("image_url")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("gallery_items").delete().eq("id", id);
  if (error) return;

  if (existing?.image_url) {
    const objectPath = extractStorageObjectPath(
      existing.image_url,
      "gallery-media"
    );
    if (objectPath) {
      await supabase.storage.from("gallery-media").remove([objectPath]);
    }
  }

  revalidatePath("/about");
  revalidatePath("/admin");
  revalidatePath("/admin/gallery");
}
