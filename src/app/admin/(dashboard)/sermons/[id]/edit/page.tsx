import Link from "next/link";
import { notFound } from "next/navigation";
import { SermonForm } from "@/components/admin/SermonForm";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateSermonAction } from "@/app/admin/(dashboard)/sermons/actions";

export const dynamic = "force-dynamic";

interface EditSermonPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditSermonPage({ params }: EditSermonPageProps) {
  await requireActiveAdmin();
  const { id } = await params;

  const supabase = await createSupabaseServerClient();
  const { data: sermon } = await supabase
    .from("sermons")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!sermon) {
    notFound();
  }

  const boundUpdate = updateSermonAction.bind(null, sermon.id);

  return (
    <section aria-labelledby="edit-sermon-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="edit-sermon-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Edit Sermon
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Update devotional notes or optional video, cover, and MP3 media.
          </p>
        </div>

        <Link
          href="/admin/sermons"
          className="text-sm font-semibold text-[#16325c] underline underline-offset-4"
        >
          Back to Sermons
        </Link>
      </div>

      <SermonForm
        action={boundUpdate}
        initialSermon={sermon}
        submitLabel="Update Sermon"
      />
    </section>
  );
}
