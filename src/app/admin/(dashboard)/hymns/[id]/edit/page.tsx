import { notFound } from "next/navigation";
import { HymnForm } from "@/components/admin/HymnForm";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { mapHymnRowToPublicRecord } from "@/lib/hymns/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateHymnAction } from "../../actions";

export const dynamic = "force-dynamic";

interface EditHymnPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditAdminHymnPage({ params }: EditHymnPageProps) {
  await requireActiveAdmin();
  const { id } = await params;

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("hymns")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  const boundUpdateAction = updateHymnAction.bind(null, data.id);

  return (
    <section aria-labelledby="edit-hymn-heading" className="space-y-6">
      <div>
        <h1
          id="edit-hymn-heading"
          className="font-display text-3xl font-bold text-[#0b1d3a]"
        >
          Edit Hymn #{data.hymn_number}
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Update lyrics or Yoruba diacritics; synced devices pick up changes
          automatically.
        </p>
      </div>

      <HymnForm
        action={boundUpdateAction}
        initialHymn={mapHymnRowToPublicRecord(data)}
        submitLabel="Save Changes"
      />
    </section>
  );
}
