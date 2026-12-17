import { HymnForm } from "@/components/admin/HymnForm";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createHymnAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewAdminHymnPage() {
  await requireActiveAdmin();

  return (
    <section aria-labelledby="new-hymn-heading" className="space-y-6">
      <div>
        <h1
          id="new-hymn-heading"
          className="font-display text-3xl font-bold text-[#0b1d3a]"
        >
          Add New Hymn
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Enter English lyrics and optionally populate Yorùbá lyrics now or
          merge them later.
        </p>
      </div>

      <HymnForm action={createHymnAction} submitLabel="Create Hymn" />
    </section>
  );
}
