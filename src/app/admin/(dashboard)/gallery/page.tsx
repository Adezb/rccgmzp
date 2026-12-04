import Image from "next/image";
import { ConfirmDeleteButton } from "@/components/admin/ConfirmDeleteButton";
import { GalleryUploadForm } from "@/components/admin/GalleryUploadForm";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { GALLERY_CATEGORIES } from "@/lib/validators/gallery";
import {
  deleteGalleryItemAction,
  toggleGalleryPublishAction,
  updateGalleryItemAction,
} from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminGalleryPage() {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: items, error } = await supabase
    .from("gallery_items")
    .select("*")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: false });

  return (
    <section aria-labelledby="admin-gallery-heading" className="space-y-8">
      <div>
        <h1
          id="admin-gallery-heading"
          className="font-display text-3xl font-bold text-[#0b1d3a]"
        >
          Parish Photo Gallery
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Upload worship and Zion Basilica photographs compressed automatically
          to WebP to preserve storage quota.
        </p>
      </div>

      <GalleryUploadForm />

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load gallery items: {error.message}
        </div>
      ) : !items || items.length === 0 ? (
        <Card tinted className="py-10 text-center">
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            No Gallery Photos Uploaded Yet
          </h2>
          <p className="mt-2 text-sm text-[#475569]">
            Use the uploader above to publish your first parish photograph.
          </p>
        </Card>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between gap-4 p-4">
              <div className="space-y-3">
                <div className="overflow-hidden rounded-xl bg-[#0b1d3a]/5">
                  <Image
                    src={item.image_url}
                    alt={item.title}
                    width={800}
                    height={600}
                    loading="lazy"
                    unoptimized
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="gold">{item.category}</Badge>
                  <Badge tone={item.is_published ? "navy" : "neutral"}>
                    {item.is_published ? "Published" : "Hidden"}
                  </Badge>
                </div>

                <form action={updateGalleryItemAction} className="space-y-2.5">
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="image_url" value={item.image_url} />
                  {item.is_published ? (
                    <input type="hidden" name="is_published" value="on" />
                  ) : null}

                  <div>
                    <label
                      htmlFor={`title-${item.id}`}
                      className="text-xs font-semibold text-[#475569]"
                    >
                      Title
                    </label>
                    <input
                      id={`title-${item.id}`}
                      name="title"
                      type="text"
                      required
                      defaultValue={item.title}
                      className="mt-1 min-h-10 w-full rounded-lg border border-[#475569]/60 bg-white px-3 py-1.5 text-sm text-[#0b1d3a]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor={`cat-${item.id}`}
                        className="text-xs font-semibold text-[#475569]"
                      >
                        Category
                      </label>
                      <select
                        id={`cat-${item.id}`}
                        name="category"
                        defaultValue={item.category}
                        className="mt-1 min-h-10 w-full rounded-lg border border-[#475569]/60 bg-white px-2 py-1.5 text-xs text-[#0b1d3a]"
                      >
                        {GALLERY_CATEGORIES.map((category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`order-${item.id}`}
                        className="text-xs font-semibold text-[#475569]"
                      >
                        Order
                      </label>
                      <input
                        id={`order-${item.id}`}
                        name="display_order"
                        type="text"
                        inputMode="numeric"
                        defaultValue={String(item.display_order)}
                        className="mt-1 min-h-10 w-full rounded-lg border border-[#475569]/60 bg-white px-2.5 py-1.5 text-xs text-[#0b1d3a]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`cap-${item.id}`}
                      className="text-xs font-semibold text-[#475569]"
                    >
                      Caption
                    </label>
                    <input
                      id={`cap-${item.id}`}
                      name="caption"
                      type="text"
                      defaultValue={item.caption ?? ""}
                      className="mt-1 min-h-10 w-full rounded-lg border border-[#475569]/60 bg-white px-3 py-1.5 text-xs text-[#0b1d3a]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="inline-flex min-h-9 w-full items-center justify-center rounded-lg bg-[#0b1d3a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#16325c]"
                  >
                    Save Details
                  </button>
                </form>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#0b1d3a]/10 pt-3">
                <form action={toggleGalleryPublishAction}>
                  <input type="hidden" name="id" value={item.id} />
                  <input
                    type="hidden"
                    name="nextPublished"
                    value={String(!item.is_published)}
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-9 items-center rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                  >
                    {item.is_published ? "Hide" : "Publish"}
                  </button>
                </form>

                <ConfirmDeleteButton
                  itemTitle={item.title}
                  action={deleteGalleryItemAction}
                  hiddenFields={{ id: item.id }}
                />
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
