"use client";

import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Lock,
  Pencil,
  Plus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  createWordSegmentAction,
  deleteWordSegmentAction,
  reorderWordSegmentAction,
  toggleWordSegmentActiveAction,
  updateWordSegmentAction,
  type WordSegmentActionState,
} from "@/app/admin/(dashboard)/sermons/segments/actions";
import { ConfirmDeleteButton } from "@/components/admin/ConfirmDeleteButton";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ModalDialog } from "@/components/ui/ModalDialog";
import type { WordSegment } from "@/types/database";

export interface WordSegmentWithCount extends WordSegment {
  post_count: number | null;
}

interface WordSegmentsManagerProps {
  segments: WordSegmentWithCount[];
  countsError?: string | null;
}

interface SegmentFormFields {
  name: string;
  short_label: string;
  slug: string;
  sort_order: string;
  description: string;
  is_active: boolean;
}

interface SegmentSubmissionState extends WordSegmentActionState {
  completionSeq: number;
  sessionId?: number;
}

export function WordSegmentsManager({
  segments,
  countsError,
}: WordSegmentsManagerProps) {
  const router = useRouter();
  const [isMutating, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const nextSessionIdRef = useRef(1);
  const [editSession, setEditSession] = useState<{
    segment: WordSegmentWithCount;
    sessionId: number;
  } | null>(null);

  const [createFields, setCreateFields] = useState<SegmentFormFields>({
    name: "",
    short_label: "",
    slug: "",
    sort_order: "1",
    description: "",
    is_active: true,
  });
  const [createOrderTouched, setCreateOrderTouched] = useState(false);

  const [editFields, setEditFields] = useState<SegmentFormFields>({
    name: "",
    short_label: "",
    slug: "",
    sort_order: "0",
    description: "",
    is_active: true,
  });

  const [createState, createFormAction, isCreating] = useActionState<
    SegmentSubmissionState,
    FormData
  >(
    async (prevState, formData) => {
      const res = await createWordSegmentAction(prevState, formData);
      return {
        ...res,
        completionSeq: prevState.completionSeq + 1,
      };
    },
    { completionSeq: 0 }
  );

  const [editState, editFormAction, isEditing] = useActionState<
    SegmentSubmissionState,
    FormData
  >(
    async (prevState, formData) => {
      const rawSessionId = formData.get("_session_id");
      const submittingSessionId =
        typeof rawSessionId === "string"
          ? Number.parseInt(rawSessionId, 10)
          : undefined;
      if (!editSession || editSession.sessionId !== submittingSessionId) {
        return {
          error: "Edit session changed before save completed.",
          completionSeq: prevState.completionSeq + 1,
          sessionId: submittingSessionId,
        };
      }
      const res = await updateWordSegmentAction(
        editSession.segment.id,
        prevState,
        formData
      );
      return {
        ...res,
        completionSeq: prevState.completionSeq + 1,
        sessionId: submittingSessionId,
      };
    },
    { completionSeq: 0 }
  );

  useEffect(() => {
    if (!createState.success) return;
    setCreateFields({
      name: "",
      short_label: "",
      slug: "",
      sort_order: "1",
      description: "",
      is_active: true,
    });
    setCreateOrderTouched(false);
    setActionError(null);
    router.refresh();
  }, [createState, router]);

  useEffect(() => {
    if (!editState.success) return;
    setActionError(null);
    setEditSession((current) =>
      current && current.sessionId === editState.sessionId ? null : current
    );
    router.refresh();
  }, [editState, router]);

  function openEditSession(segment: WordSegmentWithCount) {
    if (isEditing || isMutating) return;
    const sessionId = nextSessionIdRef.current;
    nextSessionIdRef.current += 1;
    setEditFields({
      name: segment.name,
      short_label: segment.short_label,
      slug: segment.slug,
      sort_order: String(segment.sort_order),
      description: segment.description ?? "",
      is_active: segment.is_active,
    });
    setEditSession({ segment, sessionId });
  }

  function handleToggleActive(segment: WordSegmentWithCount) {
    setActionError(null);
    startTransition(async () => {
      const res = await toggleWordSegmentActiveAction(
        segment.id,
        !segment.is_active
      );
      if (res.error) {
        setActionError(res.error);
      } else {
        startTransition(() => {
          router.refresh();
        });
      }
    });
  }

  function handleReorder(segmentId: string, direction: "up" | "down") {
    setActionError(null);
    startTransition(async () => {
      const res = await reorderWordSegmentAction(segmentId, direction);
      if (res.error) {
        setActionError(res.error);
      } else {
        startTransition(() => {
          router.refresh();
        });
      }
    });
  }

  async function handleDelete(segmentId: string) {
    setActionError(null);
    const res = await deleteWordSegmentAction(segmentId);
    if (res.error) {
      setActionError(res.error);
    } else {
      router.refresh();
    }
  }

  const nextDefaultOrder =
    segments.length > 0
      ? Math.min(9999, Math.max(...segments.map((s) => s.sort_order)) + 1)
      : 1;
  const createSortOrderValue = createOrderTouched
    ? createFields.sort_order
    : String(nextDefaultOrder);

  const activeEditError =
    editSession && editState.sessionId === editSession.sessionId
      ? editState.error
      : undefined;
  const activeEditFieldErrors =
    editSession && editState.sessionId === editSession.sessionId
      ? editState.fieldErrors
      : undefined;

  return (
    <div className="space-y-8">
      {countsError ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-semibold text-[#8b1e2d]"
        >
          Entry counts are currently unavailable ({countsError}). Segment
          deletion is disabled until counts load.
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-semibold text-[#8b1e2d]"
        >
          {actionError}
        </div>
      ) : null}

      <Card className="space-y-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            Add Content Segment
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Add new Word &amp; Devotionals sections (e.g., Sunday School
            Lessons, House Fellowship Manuals) without code deployments.
          </p>
        </div>

        <form action={createFormAction} className="space-y-5" noValidate>
          <fieldset disabled={isCreating} className="min-w-0 space-y-5">
          {createState.error ? (
            <div
              role="alert"
              className="rounded-lg border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-4 py-2.5 text-sm font-semibold text-[#8b1e2d]"
            >
              {createState.error}
            </div>
          ) : null}
          {createState.success ? (
            <div
              role="status"
              className="rounded-lg border border-[#15803d]/30 bg-[#15803d]/10 px-4 py-2.5 text-sm font-semibold text-[#166534]"
            >
              {createState.success}
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="seg-name"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Segment Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="seg-name"
                name="name"
                type="text"
                required
                value={createFields.name}
                onChange={(e) =>
                  setCreateFields((prev) => ({
                    ...prev,
                    name: e.target.value,
                  }))
                }
                placeholder="e.g. Sunday School Lessons"
                className="min-h-11 rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
              />
              {createState.fieldErrors?.name?.[0] ? (
                <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                  {createState.fieldErrors.name[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="seg-short-label"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Compact Tab Label <span aria-hidden="true">*</span>
              </label>
              <input
                id="seg-short-label"
                name="short_label"
                type="text"
                required
                value={createFields.short_label}
                onChange={(e) =>
                  setCreateFields((prev) => ({
                    ...prev,
                    short_label: e.target.value,
                  }))
                }
                placeholder="e.g. Sunday School"
                className="min-h-11 rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
              />
              {createState.fieldErrors?.short_label?.[0] ? (
                <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                  {createState.fieldErrors.short_label[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="seg-slug"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                URL Slug (optional)
              </label>
              <input
                id="seg-slug"
                name="slug"
                type="text"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={createFields.slug}
                onChange={(e) =>
                  setCreateFields((prev) => ({
                    ...prev,
                    slug: e.target.value,
                  }))
                }
                placeholder="auto-generated-from-name"
                className="min-h-11 rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
              />
              {createState.fieldErrors?.slug?.[0] ? (
                <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                  {createState.fieldErrors.slug[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="seg-sort-order"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Sort Order
              </label>
              <input
                id="seg-sort-order"
                name="sort_order"
                type="number"
                min={0}
                max={9999}
                value={createSortOrderValue}
                onChange={(e) => {
                  setCreateOrderTouched(true);
                  setCreateFields((prev) => ({
                    ...prev,
                    sort_order: e.target.value,
                  }));
                }}
                className="min-h-11 rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
              />
              {createState.fieldErrors?.sort_order?.[0] ? (
                <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                  {createState.fieldErrors.sort_order[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5 md:col-span-2 lg:col-span-3">
              <label
                htmlFor="seg-description"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Description (optional)
              </label>
              <input
                id="seg-description"
                name="description"
                type="text"
                value={createFields.description}
                onChange={(e) =>
                  setCreateFields((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                placeholder="Short summary displayed to editors and readers"
                className="min-h-11 rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
              />
              {createState.fieldErrors?.description?.[0] ? (
                <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                  {createState.fieldErrors.description[0]}
                </p>
              ) : null}
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-[#0b1d3a]">
                <input
                  name="is_active"
                  type="checkbox"
                  checked={createFields.is_active}
                  onChange={(e) =>
                    setCreateFields((prev) => ({
                      ...prev,
                      is_active: e.target.checked,
                    }))
                  }
                  className="size-5 rounded border-[#475569] accent-[#0b1d3a]"
                />
                <span>Active on public site</span>
              </label>
            </div>
          </div>

          <div>
            <Button type="submit" disabled={isCreating}>
              <Plus aria-hidden="true" className="size-4" />
              <span>{isCreating ? "Adding Segment..." : "Create Segment"}</span>
            </Button>
          </div>
          </fieldset>
        </form>
      </Card>

      <div className="overflow-x-auto rounded-2xl border border-[#0b1d3a]/15 bg-white shadow-xs">
        <table className="w-full border-collapse text-start text-sm">
          <caption className="sr-only">Word &amp; Devotional Segments</caption>
          <thead>
            <tr className="border-b border-[#0b1d3a]/15 bg-[#faf9f6] text-xs font-bold tracking-wider text-[#475569] uppercase">
              <th scope="col" className="px-4 py-3 text-start">
                Order
              </th>
              <th scope="col" className="px-4 py-3 text-start">
                Segment
              </th>
              <th scope="col" className="px-4 py-3 text-start">
                Tab Label &amp; Slug
              </th>
              <th scope="col" className="px-4 py-3 text-start">
                Posts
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
            {segments.map((segment, index) => {
              const isCoreSermons = segment.slug === "sermons";
              const canDelete = !segment.is_system && segment.post_count === 0;

              return (
                <tr key={segment.id} className="hover:bg-[#faf9f6]/60">
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <div className="flex items-center gap-1">
                      <span className="w-6 font-bold tabular-nums text-[#0b1d3a]">
                        {segment.sort_order}
                      </span>
                      <button
                        type="button"
                        disabled={isMutating || index === 0}
                        onClick={() => handleReorder(segment.id, "up")}
                        aria-label={`Move ${segment.name} up`}
                        className="inline-flex size-8 items-center justify-center rounded-md border border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6] disabled:opacity-35"
                      >
                        <ArrowUp aria-hidden="true" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isMutating || index === segments.length - 1}
                        onClick={() => handleReorder(segment.id, "down")}
                        aria-label={`Move ${segment.name} down`}
                        className="inline-flex size-8 items-center justify-center rounded-md border border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6] disabled:opacity-35"
                      >
                        <ArrowDown aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-[#0b1d3a]">
                        {segment.name}
                      </p>
                      {segment.is_system ? (
                        <Badge
                          tone="navy"
                          icon={<Lock className="size-3" />}
                        >
                          System
                        </Badge>
                      ) : (
                        <Badge tone="neutral">Custom</Badge>
                      )}
                    </div>
                    {segment.description ? (
                      <p className="mt-1 max-w-md text-xs text-[#475569]">
                        {segment.description}
                      </p>
                    ) : null}
                  </td>

                  <td className="px-4 py-3.5">
                    <p className="font-medium text-[#16325c]">
                      {segment.short_label}
                    </p>
                    <p className="font-mono text-xs text-[#64748b]">
                      ?segment={segment.slug}
                    </p>
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5 font-semibold tabular-nums text-[#0b1d3a]">
                    {segment.post_count === null
                      ? "Unavailable"
                      : segment.post_count}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5">
                    <Badge tone={segment.is_active ? "gold" : "neutral"}>
                      {segment.is_active ? "Active" : "Hidden"}
                    </Badge>
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={isMutating || isCoreSermons}
                        title={
                          isCoreSermons
                            ? "The core Sermons segment must remain active."
                            : undefined
                        }
                        onClick={() => handleToggleActive(segment)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {segment.is_active ? (
                          <EyeOff aria-hidden="true" className="size-3.5" />
                        ) : (
                          <Eye aria-hidden="true" className="size-3.5" />
                        )}
                        <span>{segment.is_active ? "Hide" : "Activate"}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isEditing || isMutating}
                        onClick={() => openEditSession(segment)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                        <span>Edit</span>
                      </button>

                      {canDelete ? (
                        <ConfirmDeleteButton
                          itemTitle={segment.name}
                          onConfirm={() => handleDelete(segment.id)}
                        />
                      ) : (
                        <button
                          type="button"
                          disabled
                          title={
                            segment.is_system
                              ? "Core system segments cannot be deleted."
                              : segment.post_count === null
                                ? "Entry count unavailable. Reload before deleting."
                                : `Reassign or delete ${segment.post_count} linked entry(ies) first.`
                          }
                          className="inline-flex min-h-9 cursor-not-allowed items-center rounded-lg border border-[#0b1d3a]/15 bg-[#f2eee6] px-3 py-1.5 text-xs font-semibold text-[#64748b]"
                        >
                          {segment.is_system
                            ? "Protected"
                            : segment.post_count === null
                              ? "Count unavailable"
                              : `In use (${segment.post_count})`}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ModalDialog
        open={Boolean(editSession)}
        onOpenChange={(open) => {
          if (!open && !isEditing) setEditSession(null);
        }}
        title={
          editSession
            ? `Edit "${editSession.segment.name}"`
            : "Edit Segment"
        }
        maxWidthClass="max-w-lg"
      >
        {editSession ? (
          <form
            key={`${editSession.segment.id}-${editSession.sessionId}`}
            action={editFormAction}
            className="space-y-4"
            noValidate
          >
            <input
              type="hidden"
              name="_session_id"
              value={String(editSession.sessionId)}
            />
            {editSession.segment.slug === "sermons" ? (
              <input type="hidden" name="is_active" value="on" />
            ) : null}
            <fieldset disabled={isEditing} className="min-w-0 space-y-4">
            {activeEditError ? (
              <div
                role="alert"
                className="rounded-lg border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-3.5 py-2.5 text-xs font-semibold text-[#8b1e2d]"
              >
                {activeEditError}
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="edit-seg-name"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Segment Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="edit-seg-name"
                name="name"
                type="text"
                required
                value={editFields.name}
                onChange={(e) =>
                  setEditFields((prev) => ({ ...prev, name: e.target.value }))
                }
                className="min-h-11 rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
              />
              {activeEditFieldErrors?.name?.[0] ? (
                <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                  {activeEditFieldErrors.name[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="edit-seg-short-label"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Compact Tab Label <span aria-hidden="true">*</span>
              </label>
              <input
                id="edit-seg-short-label"
                name="short_label"
                type="text"
                required
                value={editFields.short_label}
                onChange={(e) =>
                  setEditFields((prev) => ({
                    ...prev,
                    short_label: e.target.value,
                  }))
                }
                className="min-h-11 rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
              />
              {activeEditFieldErrors?.short_label?.[0] ? (
                <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                  {activeEditFieldErrors.short_label[0]}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-seg-slug"
                  className="text-sm font-semibold text-[#0b1d3a]"
                >
                  URL Slug {editSession.segment.is_system ? "(locked)" : ""}
                </label>
                <input
                  id="edit-seg-slug"
                  name="slug"
                  type="text"
                  value={editFields.slug}
                  readOnly={editSession.segment.is_system}
                  onChange={(e) => {
                    if (editSession.segment.is_system) return;
                    setEditFields((prev) => ({
                      ...prev,
                      slug: e.target.value,
                    }));
                  }}
                  className={`min-h-11 rounded-lg border border-[#475569] px-3 py-2 font-mono text-sm text-[#0b1d3a] ${
                    editSession.segment.is_system ? "bg-[#f2eee6]" : "bg-white"
                  }`}
                />
                {activeEditFieldErrors?.slug?.[0] ? (
                  <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                    {activeEditFieldErrors.slug[0]}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-seg-sort-order"
                  className="text-sm font-semibold text-[#0b1d3a]"
                >
                  Sort Order
                </label>
                <input
                  id="edit-seg-sort-order"
                  name="sort_order"
                  type="number"
                  min={0}
                  max={9999}
                  value={editFields.sort_order}
                  onChange={(e) =>
                    setEditFields((prev) => ({
                      ...prev,
                      sort_order: e.target.value,
                    }))
                  }
                  className="min-h-11 rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
                />
                {activeEditFieldErrors?.sort_order?.[0] ? (
                  <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                    {activeEditFieldErrors.sort_order[0]}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="edit-seg-description"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Description (optional)
              </label>
              <textarea
                id="edit-seg-description"
                name="description"
                rows={2}
                value={editFields.description}
                onChange={(e) =>
                  setEditFields((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                className="rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
              />
              {activeEditFieldErrors?.description?.[0] ? (
                <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                  {activeEditFieldErrors.description[0]}
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-2.5">
              <input
                id="edit-seg-active"
                name="is_active"
                type="checkbox"
                checked={editFields.is_active}
                disabled={editSession.segment.slug === "sermons"}
                onChange={(e) =>
                  setEditFields((prev) => ({
                    ...prev,
                    is_active: e.target.checked,
                  }))
                }
                className="size-5 rounded border-[#475569] accent-[#0b1d3a]"
              />
              <label
                htmlFor="edit-seg-active"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Active on public website{" "}
                {editSession.segment.slug === "sermons"
                  ? "(required for default Sermons)"
                  : ""}
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#0b1d3a]/10 pt-4">
              <Button
                variant="secondary"
                disabled={isEditing}
                onClick={() => setEditSession(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isEditing}>
                {isEditing ? "Saving..." : "Save Changes"}
              </Button>
            </div>
            </fieldset>
          </form>
        ) : null}
      </ModalDialog>
    </div>
  );
}
