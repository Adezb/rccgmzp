import { Plus, Presentation } from "lucide-react";
import { AdminHymnsClient } from "@/components/admin/AdminHymnsClient";
import { ButtonLink } from "@/components/ui/Button";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { mapHymnRowToPublicRecord } from "@/lib/hymns/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteHymnAction, toggleHymnPublishAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminHymnsPage() {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("hymns")
    .select("*")
    .order("hymn_number", { ascending: true });

  const hymns = (data ?? []).map(mapHymnRowToPublicRecord);

  return (
    <section aria-labelledby="admin-hymns-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="admin-hymns-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Bilingual RCCG Hymnal
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Manage English &amp; Yorùbá hymns, merge Yorùbá translations via JSON,
            and sync updates automatically to member phones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href="/admin/presenter" variant="secondary">
            <Presentation aria-hidden="true" className="size-4" />
            <span>Open Presenter</span>
          </ButtonLink>

          <ButtonLink href="/admin/hymns/new">
            <Plus aria-hidden="true" className="size-4" />
            <span>New Hymn</span>
          </ButtonLink>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load hymns: {error.message}
        </div>
      ) : (
        <AdminHymnsClient
          hymns={hymns}
          togglePublishAction={toggleHymnPublishAction}
          deleteHymnAction={deleteHymnAction}
        />
      )}
    </section>
  );
}
