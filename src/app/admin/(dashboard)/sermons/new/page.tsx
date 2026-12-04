import Link from "next/link";
import { SermonForm } from "@/components/admin/SermonForm";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSermonAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewSermonPage() {
  await requireActiveAdmin();

  return (
    <section aria-labelledby="new-sermon-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="new-sermon-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            New Sermon or Devotional
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Required fields: Title, Preacher, Scripture Reference, Date, and
            Devotional Notes. Media attachments are optional.
          </p>
        </div>

        <Link
          href="/admin/sermons"
          className="text-sm font-semibold text-[#16325c] underline underline-offset-4"
        >
          Back to Sermons
        </Link>
      </div>

      <SermonForm action={createSermonAction} submitLabel="Save Sermon" />
    </section>
  );
}
