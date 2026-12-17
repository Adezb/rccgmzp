"use client";

import { ExternalLink, Languages, Pencil, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ConfirmDeleteButton } from "@/components/admin/ConfirmDeleteButton";
import { HymnBulkImporter } from "@/components/admin/HymnBulkImporter";
import { Badge } from "@/components/ui/Badge";
import { normalizeSearchText, normalizeYorubaDisplay } from "@/lib/hymns/text";
import type { HymnPublicRecord } from "@/types/database";

interface AdminHymnsClientProps {
  hymns: HymnPublicRecord[];
  togglePublishAction: (formData: FormData) => Promise<void>;
  deleteHymnAction: (formData: FormData) => Promise<void>;
}

export function AdminHymnsClient({
  hymns,
  togglePublishAction,
  deleteHymnAction,
}: AdminHymnsClientProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "yo" | "en_only" | "draft">("all");
  const [showImporter, setShowImporter] = useState(false);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(query);
    return hymns.filter((hymn) => {
      const hasYo = Boolean(hymn.title_yo && hymn.stanzas_yo?.length);
      if (filter === "yo" && !hasYo) return false;
      if (filter === "en_only" && hasYo) return false;
      if (filter === "draft" && hymn.is_published) return false;

      if (!q) return true;
      const haystack = normalizeSearchText(
        `${hymn.hymn_number} ${hymn.title_en} ${hymn.title_yo ?? ""}`
      );
      return haystack.includes(q);
    });
  }, [hymns, query, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `All (${hymns.length})` },
              {
                id: "yo",
                label: `Bilingual EN+YO (${hymns.filter((h) => Boolean(h.title_yo && h.stanzas_yo?.length)).length})`,
              },
              {
                id: "en_only",
                label: `English Only (${hymns.filter((h) => !(h.title_yo && h.stanzas_yo?.length)).length})`,
              },
              {
                id: "draft",
                label: `Unpublished (${hymns.filter((h) => !h.is_published).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`inline-flex min-h-9 items-center rounded-full border px-3.5 py-1 text-xs font-bold ${
                filter === tab.id
                  ? "border-[#0b1d3a] bg-[#0b1d3a] text-[#f3e4b2]"
                  : "border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowImporter((prev) => !prev)}
          className="inline-flex min-h-10 items-center rounded-lg border border-[#c59b27] bg-[#f3e4b2]/45 px-4 py-2 text-xs font-bold text-[#0b1d3a] hover:bg-[#f3e4b2]"
        >
          {showImporter ? "Hide Bulk JSON Importer" : "Bulk JSON Importer"}
        </button>
      </div>

      {showImporter ? <HymnBulkImporter /> : null}

      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#475569]"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter admin hymns by number or title..."
          aria-label="Filter admin hymns"
          className="min-h-11 w-full rounded-xl border border-[#475569] bg-white py-2 pr-4 pl-10 text-sm text-[#0b1d3a]"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#0b1d3a]/15 bg-white shadow-xs">
        <table className="w-full border-collapse text-start text-sm">
          <caption className="sr-only">RCCG Parish Hymnal Catalog</caption>
          <thead>
            <tr className="border-b border-[#0b1d3a]/15 bg-[#faf9f6] text-xs font-bold tracking-wider text-[#475569] uppercase">
              <th scope="col" className="px-4 py-3 text-start">
                #
              </th>
              <th scope="col" className="px-4 py-3 text-start">
                Hymn Title
              </th>
              <th scope="col" className="px-4 py-3 text-start">
                Languages
              </th>
              <th scope="col" className="px-4 py-3 text-start">
                Status
              </th>
              <th scope="col" className="px-4 py-3 text-end">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#0b1d3a]/10">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-sm text-[#475569]"
                >
                  No hymns match the current filter.
                </td>
              </tr>
            ) : (
              filtered.map((hymn) => {
                const hasYo = Boolean(
                  hymn.title_yo && hymn.stanzas_yo && hymn.stanzas_yo.length > 0
                );
                return (
                  <tr key={hymn.id} className="hover:bg-[#faf9f6]/60">
                    <td className="px-4 py-3 font-bold text-[#0b1d3a]">
                      {hymn.hymn_number}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0b1d3a]">
                        {hymn.title_en}
                      </p>
                      {hymn.title_yo ? (
                        <p className="text-xs text-[#475569]">
                          {normalizeYorubaDisplay(hymn.title_yo)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone="neutral">EN</Badge>
                        {hasYo ? (
                          <Badge
                            tone="gold"
                            icon={<Languages className="size-3" />}
                          >
                            YO
                          </Badge>
                        ) : (
                          <Badge tone="neutral">YO Pending</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={hymn.is_published ? "navy" : "neutral"}>
                        {hymn.is_published ? "Published" : "Draft"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Link
                          href={`/hymns/${hymn.hymn_number}`}
                          target="_blank"
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#0b1d3a]/20 px-2.5 py-1 text-xs font-semibold text-[#16325c] hover:bg-[#f2eee6]"
                        >
                          <span>View</span>
                          <ExternalLink aria-hidden="true" className="size-3" />
                        </Link>

                        <Link
                          href={`/admin/hymns/${hymn.id}/edit`}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#0b1d3a]/20 px-2.5 py-1 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                        >
                          <Pencil aria-hidden="true" className="size-3" />
                          <span>Edit</span>
                        </Link>

                        <form action={togglePublishAction}>
                          <input type="hidden" name="id" value={hymn.id} />
                          <input
                            type="hidden"
                            name="nextPublished"
                            value={String(!hymn.is_published)}
                          />
                          <button
                            type="submit"
                            className="inline-flex min-h-9 items-center rounded-lg border border-[#0b1d3a]/20 bg-[#faf9f6] px-2.5 py-1 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                          >
                            {hymn.is_published ? "Unpublish" : "Publish"}
                          </button>
                        </form>

                        <ConfirmDeleteButton
                          itemTitle={`Hymn #${hymn.hymn_number} — ${hymn.title_en}`}
                          action={deleteHymnAction}
                          hiddenFields={{ id: hymn.id }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
