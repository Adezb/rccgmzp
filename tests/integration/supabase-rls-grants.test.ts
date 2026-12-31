import { randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  cleanupE2EData,
  createTestSupabaseClients,
  E2E_PREFIX,
  E2E_SLUG_PREFIX,
} from "../helpers/load-env";

let mockRateLimitIp = "198.51.100.1";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-real-ip": mockRateLimitIp }),
}));

describe("Live Supabase RLS, GRANT & get_public_testimonies RPC enforcement (pealdguwxukufodoupbp)", () => {
  const { url, anonClient, adminClient } = createTestSupabaseClients();

  beforeAll(async () => {
    await cleanupE2EData(adminClient);
  });

  afterAll(async () => {
    await cleanupE2EData(adminClient);
  });

  it("denies anon SELECT with 42501 on testimonies, prayer_requests, contact_messages, and admin_profiles", async () => {
    const [testimoniesRes, prayersRes, contactsRes, adminsRes] =
      await Promise.all([
        anonClient.from("testimonies").select("*").limit(1),
        anonClient.from("prayer_requests").select("*").limit(1),
        anonClient.from("contact_messages").select("*").limit(1),
        anonClient.from("admin_profiles").select("*").limit(1),
      ]);

    expect(testimoniesRes.error?.code).toBe("42501");
    expect(prayersRes.error?.code).toBe("42501");
    expect(contactsRes.error?.code).toBe("42501");
    expect(adminsRes.error?.code).toBe("42501");
  });

  it("allows anon INSERT without .select() on public intake tables, and blocks INSERT...RETURNING (.select())", async () => {
    const testimonyPlain = await anonClient.from("testimonies").insert({
      author_name: `${E2E_PREFIX} Anon Intake`,
      category: "Thanksgiving",
      title: `${E2E_PREFIX} Plain Insert Testimony`,
      body: `${E2E_PREFIX} Thanking God for grace and safe delivery without select chaining.`,
      is_anonymous: true,
      consent_read_in_service: true,
      consent_publish_online: false,
      status: "pending",
      is_read_in_service: false,
    });
    expect(testimonyPlain.error).toBeNull();

    const prayerPlain = await anonClient.from("prayer_requests").insert({
      requester_name: null,
      requester_email: null,
      requester_phone: null,
      is_anonymous: true,
      request_body: `${E2E_PREFIX} Confidential prayer point inserted cleanly by anon.`,
      is_confidential: true,
      status: "new",
    });
    expect(prayerPlain.error).toBeNull();

    const contactPlain = await anonClient.from("contact_messages").insert({
      sender_name: `${E2E_PREFIX} Sender`,
      sender_email: "e2e-sender@example.com",
      sender_phone: null,
      subject: `${E2E_PREFIX} Contact Subject`,
      message_body: `${E2E_PREFIX} Verifying plain insert on contact_messages.`,
      status: "new",
    });
    expect(contactPlain.error).toBeNull();

    // Chaining .select() triggers RETURNING * -> MUST fail with 42501 (ADR-0002)
    const chainedInsert = await anonClient
      .from("testimonies")
      .insert({
        author_name: `${E2E_PREFIX} Chained Blocked`,
        category: "Healing",
        title: `${E2E_PREFIX} Chained Select Should Fail`,
        body: `${E2E_PREFIX} This chained select test verifies PostgREST permission denied.`,
        is_anonymous: false,
        consent_read_in_service: true,
        consent_publish_online: true,
        status: "pending",
        is_read_in_service: false,
      })
      .select();

    expect(chainedInsert.error?.code).toBe("42501");
  });

  it("get_public_testimonies() returns ONLY approved online rows, masks anonymous names, and omits PII", async () => {
    const anonSecretName = `${E2E_PREFIX} Secret Real Name`;
    const anonSecretEmail = "hidden-pulpit-only@example.com";
    const anonSecretPhone = "+2348099988877";
    const namedAuthor = `${E2E_PREFIX} Visible Author`;

    const { data: inserted, error: seedError } = await adminClient
      .from("testimonies")
      .insert([
        {
          author_name: anonSecretName,
          author_email: anonSecretEmail,
          author_phone: anonSecretPhone,
          category: "Healing",
          title: `${E2E_PREFIX} Approved Online Anon`,
          body: `${E2E_PREFIX} Healed completely by His stripes; masking must hide real author details.`,
          is_anonymous: true,
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "approved",
          is_read_in_service: false,
        },
        {
          author_name: namedAuthor,
          author_email: "named-private@example.com",
          author_phone: "+2348012340000",
          category: "Provision",
          title: `${E2E_PREFIX} Approved Online Named`,
          body: `${E2E_PREFIX} Miraculous financial provision after Sunday service.`,
          is_anonymous: false,
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "approved",
          is_read_in_service: false,
        },
        {
          author_name: `${E2E_PREFIX} Service Only Author`,
          category: "Deliverance",
          title: `${E2E_PREFIX} Service Only Excluded Online`,
          body: `${E2E_PREFIX} Approved for pulpit reading only; must NEVER appear in get_public_testimonies.`,
          is_anonymous: false,
          consent_read_in_service: true,
          consent_publish_online: false,
          status: "approved",
          is_read_in_service: false,
        },
        {
          author_name: `${E2E_PREFIX} Pending Author`,
          category: "Salvation",
          title: `${E2E_PREFIX} Pending Excluded Online`,
          body: `${E2E_PREFIX} Pending moderation; must NEVER appear in get_public_testimonies.`,
          is_anonymous: false,
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "pending",
          is_read_in_service: false,
        },
      ])
      .select("id, title");

    expect(seedError).toBeNull();
    expect(inserted).toHaveLength(4);

    const { data: rpcRows, error: rpcError } = await anonClient.rpc(
      "get_public_testimonies",
      { p_limit: 100, p_offset: 0 }
    );

    expect(rpcError).toBeNull();
    const e2eRows = (rpcRows ?? []).filter((r) =>
      r.title.startsWith(E2E_PREFIX)
    );

    const anonRow = e2eRows.find(
      (r) => r.title === `${E2E_PREFIX} Approved Online Anon`
    );
    const namedRow = e2eRows.find(
      (r) => r.title === `${E2E_PREFIX} Approved Online Named`
    );
    const serviceOnlyRow = e2eRows.find(
      (r) => r.title === `${E2E_PREFIX} Service Only Excluded Online`
    );
    const pendingRow = e2eRows.find(
      (r) => r.title === `${E2E_PREFIX} Pending Excluded Online`
    );

    expect(anonRow).toBeDefined();
    expect(anonRow?.display_name).toBe("Anonymous Member");
    expect("author_name" in (anonRow ?? {})).toBe(false);
    expect("author_email" in (anonRow ?? {})).toBe(false);
    expect("author_phone" in (anonRow ?? {})).toBe(false);

    const serializedAnon = JSON.stringify(anonRow);
    expect(serializedAnon).not.toContain(anonSecretName);
    expect(serializedAnon).not.toContain(anonSecretEmail);
    expect(serializedAnon).not.toContain(anonSecretPhone);

    expect(namedRow).toBeDefined();
    expect(namedRow?.display_name).toBe(namedAuthor);
    expect("author_email" in (namedRow ?? {})).toBe(false);
    expect("author_phone" in (namedRow ?? {})).toBe(false);

    expect(serviceOnlyRow).toBeUndefined();
    expect(pendingRow).toBeUndefined();
  });

  it("denies anon writes on CMS tables and blocks anon execution of admin/rate-limit RPCs", async () => {
    const [sermonWrite, eventWrite, galleryWrite, adminRpc, rateLimitRpc] =
      await Promise.all([
        anonClient.from("sermons").insert({
          title: `${E2E_PREFIX} Unauthorized Sermon`,
          slug: "e2e-test-unauthorized-sermon",
          preacher: "Hacker",
          scripture_reference: "John 1:1",
          sermon_date: "2026-12-01",
          devotional_text: "Should be denied by Postgres GRANT/RLS.",
          is_published: true,
        }),
        anonClient.from("events").insert({
          title: `${E2E_PREFIX} Unauthorized Event`,
          slug: "e2e-test-unauthorized-event",
          description: "Should be denied by Postgres GRANT/RLS.",
          start_at: "2026-12-20T09:00:00Z",
          location: "Test",
          is_published: true,
        }),
        anonClient.from("gallery_items").insert({
          title: `${E2E_PREFIX} Unauthorized Gallery`,
          image_url: "https://example.com/x.webp",
          category: "Worship",
        }),
        anonClient.rpc("is_active_admin"),
        anonClient.rpc("check_rate_limit", {
          p_bucket: "e2e-test-blocked",
          p_ip_hash: "0000000000000000000000000000000000000000000000000000000000000000",
          p_limit: 5,
          p_window_seconds: 900,
        }),
      ]);

    expect(sermonWrite.error?.code).toBe("42501");
    expect(eventWrite.error?.code).toBe("42501");
    expect(galleryWrite.error?.code).toBe("42501");
    expect(adminRpc.error?.code).toBe("42501");
    expect(rateLimitRpc.error?.code).toBe("42501");
  });

  it("enforces public read-only on published hymns and singleton live_projection_state, blocking anon writes with 42501", async () => {
    const { data: existingHighRows, error: highQueryError } = await adminClient
      .from("hymns")
      .select("hymn_number")
      .gte("hymn_number", 9000);
    expect(highQueryError).toBeNull();

    const usedNumbers = new Set(
      (existingHighRows ?? []).map((row) => row.hymn_number)
    );
    const availableNumbers: number[] = [];
    for (
      let candidate = 9999;
      candidate >= 9000 && availableNumbers.length < 3;
      candidate -= 1
    ) {
      if (!usedNumbers.has(candidate)) {
        availableNumbers.push(candidate);
      }
    }
    if (availableNumbers.length < 3) {
      throw new Error(
        "Could not allocate 3 unused hymn_number slots between 9000 and 9999 for RLS test."
      );
    }

    const [pubHymnNumber, draftHymnNumber, blockedHymnNumber] =
      availableNumbers as [number, number, number];

    const { data: seededRows, error: seedError } = await adminClient
      .from("hymns")
      .insert([
        {
          hymn_number: pubHymnNumber,
          title_en: `${E2E_PREFIX} Published Hymn`,
          stanzas_en: [{ number: 1, lines: ["Great is Thy faithfulness"] }],
          title_yo: "Olóòótọ́ ni Ọ́",
          stanzas_yo: [{ number: 1, lines: ["Olóòótọ́ ni Ọ́, Ọlọ́run"] }],
          is_published: true,
        },
        {
          hymn_number: draftHymnNumber,
          title_en: `${E2E_PREFIX} Draft Hymn Hidden`,
          stanzas_en: [{ number: 1, lines: ["Draft line"] }],
          is_published: false,
        },
      ])
      .select("id");

    const insertedIds = (seededRows ?? []).map((row) => row.id);

    try {
      expect(seedError).toBeNull();
      expect(insertedIds).toHaveLength(2);

      const [
        anonPubRead,
        anonDraftRead,
        anonProjRead,
        anonHymnInsert,
        anonProjUpdate,
      ] = await Promise.all([
        anonClient
          .from("hymns")
          .select("hymn_number, title_en, title_yo")
          .eq("hymn_number", pubHymnNumber)
          .maybeSingle(),
        anonClient
          .from("hymns")
          .select("hymn_number")
          .eq("hymn_number", draftHymnNumber)
          .maybeSingle(),
        anonClient
          .from("live_projection_state")
          .select("id, mode, revision")
          .eq("id", 1)
          .maybeSingle(),
        anonClient.from("hymns").insert({
          hymn_number: blockedHymnNumber,
          title_en: `${E2E_PREFIX} Blocked Anon Hymn`,
          stanzas_en: [{ number: 1, lines: ["Blocked"] }],
        }),
        anonClient
          .from("live_projection_state")
          .update({ mode: "blank" })
          .eq("id", 1),
      ]);

      expect(anonPubRead.error).toBeNull();
      expect(anonPubRead.data?.hymn_number).toBe(pubHymnNumber);
      expect(anonDraftRead.error).toBeNull();
      expect(anonDraftRead.data).toBeNull();

      expect(anonProjRead.error).toBeNull();
      expect(anonProjRead.data?.id).toBe(1);

      expect(anonHymnInsert.error?.code).toBe("42501");
      expect(anonProjUpdate.error?.code).toBe("42501");
    } finally {
      if (insertedIds.length > 0) {
        await adminClient.from("hymns").delete().in("id", insertedIds);
      }
    }
  });

  it("enforces projection-media bucket 45 MB cap, blocks anon storage writes, and persists custom/video slide_types", async () => {
    const { data: bucket, error: bucketErr } =
      await adminClient.storage.getBucket("projection-media");
    expect(bucketErr).toBeNull();
    expect(bucket?.public).toBe(true);
    expect(bucket?.file_size_limit).toBe(47185920);

    // Anon cannot upload or delete in projection-media
    const anonUpload = await anonClient.storage
      .from("projection-media")
      .upload("slides/e2e-blocked.webp", new Blob(["x"], { type: "image/webp" }));
    expect(anonUpload.error).not.toBeNull();

    const anonDelete = await anonClient.storage
      .from("projection-media")
      .remove(["slides/e2e-blocked.webp"]);
    expect(anonDelete.data ?? []).toHaveLength(0);

    // Verify live_projection_state accepts slide_type = 'custom' & 'video' and restores original state cleanly
    const { data: originalRow } = await adminClient
      .from("live_projection_state")
      .select("*")
      .eq("id", 1)
      .single();
    expect(originalRow).toBeDefined();

    try {
      const { data: customUpdated, error: customErr } = await adminClient
        .from("live_projection_state")
        .update({
          slide_type: "custom",
          custom_slides: [
            {
              id: "e2e-slide-1",
              kicker: "Order of Service",
              heading: "PRAISE & WORSHIP",
              body: null,
              footer_badge: null,
              chrome_style: "clean_banner",
              background_preset: "navy_classic",
              background_image_url: null,
              background_storage_path: null,
              scrim_opacity: 55,
            },
          ],
          active_custom_slide_id: "e2e-slide-1",
        })
        .eq("id", 1)
        .select("slide_type, active_custom_slide_id")
        .single();

      expect(customErr).toBeNull();
      expect(customUpdated?.slide_type).toBe("custom");
      expect(customUpdated?.active_custom_slide_id).toBe("e2e-slide-1");

      const { data: videoUpdated, error: videoErr } = await adminClient
        .from("live_projection_state")
        .update({
          slide_type: "video",
          video_announcement: {
            url: `${url}/storage/v1/object/public/projection-media/videos/test-check.mp4`,
            storage_path: "videos/test-check.mp4",
            title: "Integration Check",
            size_bytes: 1024,
            uploaded_at: "2026-12-18T00:00:00.000Z",
            playback_status: "idle",
            seek_time: 0,
            command_seq: 1,
            muted: false,
          },
        })
        .eq("id", 1)
        .select("slide_type")
        .single();

      expect(videoErr).toBeNull();
      expect(videoUpdated?.slide_type).toBe("video");

      const { data: anthemUpdated, error: anthemErr } = await adminClient
        .from("live_projection_state")
        .update({
          slide_type: "anthem",
          stanza_index: 8,
          font_scale: "xxlarge",
        })
        .eq("id", 1)
        .select("slide_type, stanza_index, font_scale")
        .single();

      expect(anthemErr).toBeNull();
      expect(anthemUpdated?.slide_type).toBe("anthem");
      expect(anthemUpdated?.stanza_index).toBe(8);
      expect(anthemUpdated?.font_scale).toBe("xxlarge");
    } finally {
      if (originalRow) {
        await adminClient
          .from("live_projection_state")
          .update({
            mode: originalRow.mode,
            active_hymn_number: originalRow.active_hymn_number,
            language: originalRow.language,
            slide_type: originalRow.slide_type,
            stanza_index: originalRow.stanza_index,
            custom_notice: originalRow.custom_notice,
            custom_slides: originalRow.custom_slides,
            active_custom_slide_id: originalRow.active_custom_slide_id,
            video_announcement: originalRow.video_announcement,
            qr_overlay: originalRow.qr_overlay,
            font_scale: originalRow.font_scale,
            queue: originalRow.queue,
            revision: originalRow.revision,
          })
          .eq("id", 1);
      }
    }
  });

  it("enforces word_segments RLS, system segment immutability, ON DELETE RESTRICT, and rich sermons content_json", async () => {
    const runId = Date.now().toString(36);
    const activeSlug = `${E2E_SLUG_PREFIX}seg-active-${runId}`;
    const hiddenSlug = `${E2E_SLUG_PREFIX}seg-hidden-${runId}`;
    const sermonSlug = `${E2E_SLUG_PREFIX}rich-sermon-${runId}`;

    const { data: createdSegments, error: segInsertErr } = await adminClient
      .from("word_segments")
      .insert([
        {
          slug: activeSlug,
          name: `${E2E_PREFIX} Active Custom Segment`,
          short_label: "Custom Active",
          sort_order: 20,
          is_active: true,
          is_system: false,
        },
        {
          slug: hiddenSlug,
          name: `${E2E_PREFIX} Hidden Custom Segment`,
          short_label: "Custom Hidden",
          sort_order: 21,
          is_active: false,
          is_system: false,
        },
      ])
      .select("id, slug");

    expect(segInsertErr).toBeNull();
    expect(createdSegments).toHaveLength(2);

    const activeSegId = createdSegments?.find((s) => s.slug === activeSlug)?.id;
    const hiddenSegId = createdSegments?.find((s) => s.slug === hiddenSlug)?.id;
    expect(activeSegId).toBeTruthy();
    expect(hiddenSegId).toBeTruthy();

    let sysSlugEditSucceeded = false;
    let coreSermonsHideSucceeded = false;
    let toggleSystemFlagSucceeded = false;
    let origDailyDevotional: { id: string; slug: string; name: string } | null =
      null;
    let origCoreSermons: { id: string; is_active: boolean } | null = null;
    let nonE2eOrderSnapshot: Array<{ id: string; sort_order: number }> = [];

    try {
      // Anon can read active segments, cannot read inactive segments, and cannot mutate word_segments
      const [anonActiveRead, anonHiddenRead, anonInsertSeg, anonUpdateSeg, anonDeleteSeg] =
        await Promise.all([
          anonClient
            .from("word_segments")
            .select("id, slug")
            .eq("slug", activeSlug)
            .maybeSingle(),
          anonClient
            .from("word_segments")
            .select("id, slug")
            .eq("slug", hiddenSlug)
            .maybeSingle(),
          anonClient.from("word_segments").insert({
            slug: `${E2E_SLUG_PREFIX}blocked-${runId}`,
            name: `${E2E_PREFIX} Blocked`,
            short_label: "Blocked",
          }),
          anonClient
            .from("word_segments")
            .update({ name: "Hacked" })
            .eq("slug", "sermons"),
          anonClient
            .from("word_segments")
            .delete()
            .eq("id", activeSegId!),
        ]);

      expect(anonActiveRead.error).toBeNull();
      expect(anonActiveRead.data?.slug).toBe(activeSlug);
      expect(anonHiddenRead.error).toBeNull();
      expect(anonHiddenRead.data).toBeNull();
      expect(anonInsertSeg.error?.code).toBe("42501");
      expect(anonUpdateSeg.error?.code).toBe("42501");
      expect(anonDeleteSeg.error?.code).toBe("42501");

      // Capture originals before running trigger protection probes so any unexpected write can be restored
      const [dailyOrigRes, sermonsOrigRes] = await Promise.all([
        adminClient
          .from("word_segments")
          .select("id, slug, name")
          .eq("slug", "daily-devotionals")
          .single(),
        adminClient
          .from("word_segments")
          .select("id, is_active")
          .eq("slug", "sermons")
          .single(),
      ]);
      expect(dailyOrigRes.error).toBeNull();
      expect(sermonsOrigRes.error).toBeNull();
      origDailyDevotional = dailyOrigRes.data;
      origCoreSermons = sermonsOrigRes.data;

      // BEFORE UPDATE trigger blocks modifying system segment slug or deactivating core 'sermons'
      const [sysSlugEdit, coreSermonsHide, toggleSystemFlag] = await Promise.all([
        adminClient
          .from("word_segments")
          .update({ slug: "renamed-system" })
          .eq("id", origDailyDevotional!.id),
        adminClient
          .from("word_segments")
          .update({ is_active: false })
          .eq("id", origCoreSermons!.id),
        adminClient
          .from("word_segments")
          .update({ is_system: true })
          .eq("id", activeSegId!),
      ]);

      sysSlugEditSucceeded = !sysSlugEdit.error;
      coreSermonsHideSucceeded = !coreSermonsHide.error;
      toggleSystemFlagSucceeded = !toggleSystemFlag.error;

      expect(sysSlugEdit.error?.code).toBe("42501");
      expect(coreSermonsHide.error?.code).toBe("42501");
      expect(toggleSystemFlag.error?.code).toBe("42501");

      // Insert rich-content sermon with nullable scripture_reference under activeSegId
      const { data: insertedSermon, error: sermonInsertErr } = await adminClient
        .from("sermons")
        .insert({
          segment_id: activeSegId!,
          title: `${E2E_PREFIX} Rich Content Test ${runId}`,
          slug: sermonSlug,
          preacher: "Pastor",
          scripture_reference: null,
          memory_verse: "The LORD is my shepherd.",
          attribution: "Open Heavens Test",
          sermon_date: "2026-12-22",
          devotional_text:
            "Walking daily in grace and obedience to the Word of God.",
          content_json: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "Walking daily in grace and obedience to the Word of God.",
                  },
                ],
              },
            ],
          },
          is_published: true,
        })
        .select("id, scripture_reference, content_json")
        .single();

      expect(sermonInsertErr).toBeNull();
      expect(insertedSermon?.scripture_reference).toBeNull();
      expect(insertedSermon?.content_json).toBeTruthy();

      // Reject non-object content_json via CHECK constraint
      const badJsonInsert = await adminClient.from("sermons").insert({
        segment_id: activeSegId!,
        title: `${E2E_PREFIX} Bad JSON ${runId}`,
        slug: `${E2E_SLUG_PREFIX}bad-json-${runId}`,
        preacher: "Pastor",
        sermon_date: "2026-12-22",
        devotional_text: "Invalid non-object content_json array check.",
        content_json: ["not", "an", "object"] as unknown as Record<
          string,
          never
        >,
      });
      expect(badJsonInsert.error?.code).toBe("23514");

      // ON DELETE RESTRICT (23503) blocks deleting segment with assigned sermon
      const restrictedDelete = await adminClient
        .from("word_segments")
        .delete()
        .eq("id", activeSegId!);
      expect(restrictedDelete.error?.code).toBe("23503");

      // Atomic reorder_word_segment RPC: anon blocked (42501), NULL/invalid direction blocked (22023), nonexistent ID fails atomically (P0002), admin swap commits cleanly
      const [anonReorder, nullDirReorder, invalidDirReorder, missingReorder] =
        await Promise.all([
          anonClient.rpc("reorder_word_segment", {
            p_segment_id: hiddenSegId!,
            p_direction: "up",
          }),
          adminClient.rpc("reorder_word_segment", {
            p_segment_id: hiddenSegId!,
            p_direction: null as unknown as string,
          }),
          adminClient.rpc("reorder_word_segment", {
            p_segment_id: hiddenSegId!,
            p_direction: "sideways",
          }),
          adminClient.rpc("reorder_word_segment", {
            p_segment_id: "00000000-0000-0000-0000-000000000000",
            p_direction: "up",
          }),
        ]);
      expect(anonReorder.error?.code).toBe("42501");
      expect(nullDirReorder.error?.code).toBe("22023");
      expect(invalidDirReorder.error?.code).toBe("22023");
      expect(missingReorder.error?.code).toBe("P0002");

      const { data: unchangedRows } = await adminClient
        .from("word_segments")
        .select("id, sort_order")
        .in("id", [activeSegId!, hiddenSegId!]);
      expect(unchangedRows?.find((r) => r.id === activeSegId)?.sort_order).toBe(20);
      expect(unchangedRows?.find((r) => r.id === hiddenSegId)?.sort_order).toBe(21);

      const { data: beforeOrdered, error: beforeOrderedErr } = await adminClient
        .from("word_segments")
        .select("id, sort_order")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true })
        .order("id", { ascending: true });
      expect(beforeOrderedErr).toBeNull();
      const beforeRows = beforeOrdered ?? [];
      nonE2eOrderSnapshot = beforeRows
        .filter((row) => row.id !== activeSegId && row.id !== hiddenSegId)
        .map((row) => ({ id: row.id, sort_order: row.sort_order }));

      const beforeIds = beforeRows.map((row) => row.id);
      const hiddenIdxBefore = beforeIds.indexOf(hiddenSegId!);
      expect(hiddenIdxBefore).toBeGreaterThan(0);

      const expectedIdsAfter = [...beforeIds];
      const predecessorId = expectedIdsAfter[hiddenIdxBefore - 1]!;
      expectedIdsAfter[hiddenIdxBefore - 1] = hiddenSegId!;
      expectedIdsAfter[hiddenIdxBefore] = predecessorId;

      const adminReorder = await adminClient.rpc("reorder_word_segment", {
        p_segment_id: hiddenSegId!,
        p_direction: "up",
      });
      expect(adminReorder.error).toBeNull();

      const { data: afterOrdered, error: afterOrderedErr } = await adminClient
        .from("word_segments")
        .select("id")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true })
        .order("id", { ascending: true });
      expect(afterOrderedErr).toBeNull();
      const afterIds = (afterOrdered ?? []).map((row) => row.id);
      expect(afterIds).toEqual(expectedIdsAfter);

      // Deleting the sermon unblocks deleting the non-system segment
      await adminClient.from("sermons").delete().eq("id", insertedSermon!.id);
      const cleanDelete = await adminClient
        .from("word_segments")
        .delete()
        .eq("id", activeSegId!);
      expect(cleanDelete.error).toBeNull();
    } finally {
      if (sysSlugEditSucceeded && origDailyDevotional) {
        await adminClient
          .from("word_segments")
          .update({
            slug: origDailyDevotional.slug,
            name: origDailyDevotional.name,
          })
          .eq("id", origDailyDevotional.id);
      }
      if (coreSermonsHideSucceeded && origCoreSermons) {
        await adminClient
          .from("word_segments")
          .update({ is_active: origCoreSermons.is_active })
          .eq("id", origCoreSermons.id);
      }
      if (toggleSystemFlagSucceeded && activeSegId) {
        await adminClient
          .from("word_segments")
          .update({ is_system: false })
          .eq("id", activeSegId);
      }
      for (const snap of nonE2eOrderSnapshot) {
        await adminClient
          .from("word_segments")
          .update({ sort_order: snap.sort_order })
          .eq("id", snap.id);
      }
      await cleanupE2EData(adminClient);
    }
  });

  it("denies anon all DML on push_notification_logs (42501) and enforces source_type/source_id consistency", async () => {
    const [anonSelect, anonInsert, anonUpdate, anonDelete] = await Promise.all([
      anonClient.from("push_notification_logs").select("*").limit(1),
      anonClient.from("push_notification_logs").insert({
        topic: "announcements",
        title: `${E2E_PREFIX} Blocked Anon Push Log`,
        body: "Anon clients must never read or insert push logs.",
        target_url: "/",
        source_type: "manual",
        source_id: null,
        status: "sent",
      }),
      anonClient
        .from("push_notification_logs")
        .update({ title: "Tampered" })
        .eq("source_type", "manual"),
      anonClient
        .from("push_notification_logs")
        .delete()
        .eq("source_type", "manual"),
    ]);

    expect(anonSelect.error?.code).toBe("42501");
    expect(anonInsert.error?.code).toBe("42501");
    expect(anonUpdate.error?.code).toBe("42501");
    expect(anonDelete.error?.code).toBe("42501");

    // Admin / service-role invalid source_type + source_id pairing fails CHECK (23514)
    const [manualWithSourceId, sermonWithoutSourceId] = await Promise.all([
      adminClient.from("push_notification_logs").insert({
        topic: "announcements",
        title: `${E2E_PREFIX} Invalid Manual SourceId`,
        body: "Manual broadcast must keep source_id NULL.",
        target_url: "/",
        source_type: "manual",
        source_id: "11111111-1111-4111-8111-111111111111",
        status: "sent",
      }),
      adminClient.from("push_notification_logs").insert({
        topic: "sermons",
        title: `${E2E_PREFIX} Invalid Sermon Null SourceId`,
        body: "Sermon notification requires non-null source_id.",
        target_url: "/sermons/test",
        source_type: "sermon",
        source_id: null,
        status: "sent",
      }),
    ]);

    expect(manualWithSourceId.error?.code).toBe("23514");
    expect(sermonWithoutSourceId.error?.code).toBe("23514");
  });

  it("revokes ALL anon DML on first_timers (0010), enforces check_rate_limit(12/900s), and allows 'welcome' qr_overlay", async () => {
    // Seed a dedicated test-owned row so UPDATE/DELETE probes stay strictly scoped even on shared databases
    const ownedGuestName = `${E2E_PREFIX} Owned Probe Guest ${Date.now()}`;
    const { data: ownedRow, error: ownedErr } = await adminClient
      .from("first_timers")
      .insert({
        visit_type: "first_timer",
        full_name: ownedGuestName,
        phone: "08031230099",
        entry_source: "paper_card",
        follow_up_status: "new",
      })
      .select("id")
      .single();
    expect(ownedErr).toBeNull();
    expect(ownedRow).not.toBeNull();
    const ownedRowId = ownedRow!.id;

    try {
      // 1. Anon SELECT, plain INSERT, chained INSERT...SELECT, scoped UPDATE, scoped DELETE MUST all fail with 42501
      const [
        anonSelect,
        anonPlainInsert,
        anonChainedInsert,
        anonUpdate,
        anonDelete,
        anonRateLimitRpc,
      ] = await Promise.all([
        anonClient.from("first_timers").select("*").limit(1),
        anonClient.from("first_timers").insert({
          visit_type: "both",
          full_name: `${E2E_PREFIX} Anon Direct Blocked Guest`,
          phone: "08039990001",
          entry_source: "web_qr",
          follow_up_status: "new",
        }),
        anonClient
          .from("first_timers")
          .insert({
            visit_type: "first_timer",
            full_name: `${E2E_PREFIX} Chained Blocked Guest`,
            phone: "08031234567",
            entry_source: "web_qr",
            follow_up_status: "new",
          })
          .select(),
        anonClient
          .from("first_timers")
          .update({ follow_up_status: "contacted" })
          .eq("id", ownedRowId),
        anonClient.from("first_timers").delete().eq("id", ownedRowId),
        anonClient.rpc("check_rate_limit", {
          p_bucket: "first_timer",
          p_ip_hash: "anon-blocked-test",
          p_limit: 12,
          p_window_seconds: 900,
        }),
      ]);

      expect(anonSelect.error?.code).toBe("42501");
      expect(anonPlainInsert.error?.code).toBe("42501");
      expect(anonChainedInsert.error?.code).toBe("42501");
      expect(anonUpdate.error?.code).toBe("42501");
      expect(anonDelete.error?.code).toBe("42501");
      expect(anonRateLimitRpc.error?.code).toBe("42501");

      // 2. Birthday calendar CHECK constraint still enforced even for service_role writes
      const invalidBirthday = await adminClient.from("first_timers").insert({
        visit_type: "first_timer",
        full_name: `${E2E_PREFIX} Bad Birthday`,
        phone: "08031234567",
        birth_month: 2,
        birth_day: 30,
      });
      expect(invalidBirthday.error?.code).toBe("23514");

      // 3. Valid server-side service_role insert succeeds cleanly
      const guestName = `${E2E_PREFIX} Valid Welcome Guest`;
      try {
        const validInsert = await adminClient
          .from("first_timers")
          .insert({
            visit_type: "both",
            full_name: guestName,
            phone: "08039990001",
            needs_counseling: true,
            entry_source: "web_qr",
            follow_up_status: "new",
            follow_up_notes: null,
            handled_by: null,
            contacted_at: null,
          })
          .select("id, contacted_at")
          .single();
        expect(validInsert.error).toBeNull();
        expect(validInsert.data?.contacted_at).toBeNull();

        const guestId = validInsert.data!.id;

        // Verify atomic BEFORE UPDATE trigger trg_first_timers_contacted_at (migration 0012):
        // 'new' -> 'contacted' stamps contacted_at automatically via COALESCE(OLD, NEW, now()),
        // and subsequent updates preserve the original contacted_at even if a sentinel is passed.
        const { data: firstContactRow, error: firstContactErr } =
          await adminClient
            .from("first_timers")
            .update({ follow_up_status: "contacted" })
            .eq("id", guestId)
            .select("contacted_at")
            .single();
        expect(firstContactErr).toBeNull();
        expect(typeof firstContactRow?.contacted_at).toBe("string");
        const initialContactedAt = firstContactRow!.contacted_at!;

        const { data: integratedRow, error: integratedErr } = await adminClient
          .from("first_timers")
          .update({
            follow_up_status: "integrated",
            contacted_at: "2000-01-01T00:00:00.000Z",
          })
          .eq("id", guestId)
          .select("contacted_at")
          .single();
        expect(integratedErr).toBeNull();
        expect(integratedRow?.contacted_at).toBe(initialContactedAt);

        const { data: revertedRow, error: revertedErr } = await adminClient
          .from("first_timers")
          .update({ follow_up_status: "new" })
          .eq("id", guestId)
          .select("contacted_at")
          .single();
        expect(revertedErr).toBeNull();
        expect(revertedRow?.contacted_at).toBe(initialContactedAt);

        // 4. Verify live enforcePublicRateLimit("first_timer", 12, 900) helper against migrated DB
        const { enforcePublicRateLimit } = await import(
          "@/lib/security/rate-limit"
        );
        const prevSalt = process.env.RATE_LIMIT_SALT;
        const needsTempSalt =
          !prevSalt ||
          prevSalt.trim().length < 16 ||
          prevSalt.trim().startsWith("your-") ||
          prevSalt.trim().includes("replace-with-");
        if (needsTempSalt) {
          process.env.RATE_LIMIT_SALT =
            "vitest-rate-limit-salt-pealdguwxukufodoupbp";
        }
        const randBytes = randomBytes(8);
        const hextet = (offset: number) =>
          randBytes.readUInt16BE(offset).toString(16).padStart(4, "0");
        mockRateLimitIp = `2001:db8:cafe:0:${hextet(0)}:${hextet(2)}:${hextet(4)}:${hextet(6)}`;
        expect(isIP(mockRateLimitIp)).toBe(6);

        try {
          for (let i = 1; i <= 12; i += 1) {
            const rateRes = await enforcePublicRateLimit("first_timer", 12, 900);
            expect(rateRes).toEqual({ allowed: true, skipped: false });
          }
          const blockedRateRes = await enforcePublicRateLimit(
            "first_timer",
            12,
            900
          );
          expect(blockedRateRes).toEqual({ allowed: false, skipped: false });
        } finally {
          if (needsTempSalt) {
            if (prevSalt === undefined) {
              delete process.env.RATE_LIMIT_SALT;
            } else {
              process.env.RATE_LIMIT_SALT = prevSalt;
            }
          }
        }

        // 5. Verify live_projection_state accepts qr_overlay = 'welcome' and restores original row cleanly
        let origQrOverlay: string | null = null;
        let probeRevision: number | null = null;
        let updatedProj: { qr_overlay: string; revision: number } | null = null;
        const maxCasAttempts = 3;

        try {
          for (let attempt = 0; attempt < maxCasAttempts; attempt += 1) {
            const { data: currentProj, error: currentProjErr } =
              await adminClient
                .from("live_projection_state")
                .select("qr_overlay, revision")
                .eq("id", 1)
                .single();
            expect(currentProjErr).toBeNull();
            expect(currentProj).not.toBeNull();

            const expectedRevision = Number(currentProj!.revision);
            const nextRevision = expectedRevision + 1;
            const { data: casUpdated, error: projErr } = await adminClient
              .from("live_projection_state")
              .update({ qr_overlay: "welcome", revision: nextRevision })
              .eq("id", 1)
              .eq("revision", expectedRevision)
              .select("qr_overlay, revision")
              .maybeSingle();
            expect(projErr).toBeNull();

            if (casUpdated) {
              origQrOverlay = currentProj!.qr_overlay;
              probeRevision = Number(casUpdated.revision);
              updatedProj = casUpdated;
              break;
            }
          }

          expect(updatedProj).not.toBeNull();
          expect(updatedProj!.qr_overlay).toBe("welcome");
          expect(Number(updatedProj!.revision)).toBe(probeRevision);
        } finally {
          if (origQrOverlay !== null && probeRevision !== null) {
            await adminClient
              .from("live_projection_state")
              .update({
                qr_overlay: origQrOverlay,
                revision: probeRevision + 1,
              })
              .eq("id", 1)
              .eq("revision", probeRevision);
          }
        }
      } finally {
        await adminClient.from("first_timers").delete().eq("full_name", guestName);
      }
    } finally {
      await adminClient.from("first_timers").delete().eq("id", ownedRowId);
    }
  }, 20000);

  it("enforces private testimony-audio bucket (0013), zero anon storage access, audio CHECK/UNIQUE/RLS, and extended get_public_testimonies()", async () => {
    const publicAudioPath = "audio/11111111-1111-4111-8111-111111111101.wav";
    const pastoralAudioPath = "audio/11111111-1111-4111-8111-111111111102.wav";
    const probeStoragePath = "audio/11111111-1111-4111-8111-111111111199.wav";

    // 1. Bucket config verification
    const { data: bucket, error: bucketErr } =
      await adminClient.storage.getBucket("testimony-audio");
    expect(bucketErr).toBeNull();
    expect(bucket?.public).toBe(false);
    expect(bucket?.file_size_limit).toBe(3145728);
    expect(bucket?.allowed_mime_types).toEqual(
      expect.arrayContaining([
        "audio/webm",
        "audio/mp4",
        "audio/mpeg",
        "audio/ogg",
        "audio/x-m4a",
        "audio/aac",
        "audio/wav",
        "audio/wave",
        "audio/x-wav",
      ])
    );

    // 2. Upload a real tiny audio fixture via service_role and verify ZERO anon Storage access
    const tinyWav = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
      0x66, 0x6d, 0x74, 0x20, 0x10, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00,
      0x40, 0x1f, 0x00, 0x00, 0x80, 0x3e, 0x00, 0x00, 0x02, 0x00, 0x10, 0x00,
      0x64, 0x61, 0x74, 0x61, 0x00, 0x00, 0x00, 0x00,
    ]);
    const { error: adminUploadErr } = await adminClient.storage
      .from("testimony-audio")
      .upload(probeStoragePath, tinyWav, {
        contentType: "audio/wav",
        upsert: true,
      });
    expect(adminUploadErr).toBeNull();

    try {
      const [
        anonUpload,
        anonDownload,
        anonList,
        anonSign,
        anonDelete,
      ] = await Promise.all([
        anonClient.storage
          .from("testimony-audio")
          .upload("audio/22222222-2222-4222-8222-222222222222.wav", tinyWav, {
            contentType: "audio/wav",
          }),
        anonClient.storage.from("testimony-audio").download(probeStoragePath),
        anonClient.storage.from("testimony-audio").list("audio"),
        anonClient.storage
          .from("testimony-audio")
          .createSignedUrl(probeStoragePath, 60),
        anonClient.storage.from("testimony-audio").remove([probeStoragePath]),
      ]);

      expect(anonUpload.error).not.toBeNull();
      expect(anonDownload.error).not.toBeNull();
      expect(anonList.data ?? []).toHaveLength(0);
      expect(anonSign.data).toBeNull();
      expect(anonSign.error).not.toBeNull();
      expect(anonDelete.data ?? []).toHaveLength(0);

      // 3. Hardened anon INSERT RLS checks (42501)
      const [spoofApproved, spoofSummary, shortWritten] = await Promise.all([
        anonClient.from("testimonies").insert({
          author_name: `${E2E_PREFIX} Spoof Approved`,
          category: "Healing",
          title: `${E2E_PREFIX} Spoof Approved Title`,
          body: `${E2E_PREFIX} Attempting to bypass moderation status.`,
          submission_type: "written",
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "approved",
          is_read_in_service: false,
        }),
        anonClient.from("testimonies").insert({
          author_name: `${E2E_PREFIX} Spoof Summary`,
          category: "Healing",
          title: `${E2E_PREFIX} Spoof Summary Title`,
          body: `${E2E_PREFIX} Attempting to inject admin pulpit summary.`,
          pulpit_summary: "Injected summary",
          submission_type: "written",
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "pending",
          is_read_in_service: false,
        }),
        anonClient.from("testimonies").insert({
          author_name: `${E2E_PREFIX} Short Written`,
          category: "Healing",
          title: `${E2E_PREFIX} Short Written Title`,
          body: "Too short",
          submission_type: "written",
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "pending",
          is_read_in_service: false,
        }),
      ]);

      expect(spoofApproved.error?.code).toBe("42501");
      expect(spoofSummary.error?.code).toBe("42501");
      expect(shortWritten.error?.code).toBe("42501");

      // 4. CHECK constraint checks (23514) & partial unique index (23505)
      const [badPath, oversizedAudio, badAudioConsent] = await Promise.all([
        adminClient.from("testimonies").insert({
          author_name: `${E2E_PREFIX} Bad Path`,
          category: "Thanksgiving",
          title: `${E2E_PREFIX} Bad Path Title`,
          body: null,
          submission_type: "audio",
          audio_storage_path: "audio/../bad.wav",
          audio_mime_type: "audio/wav",
          audio_duration_seconds: 30,
          audio_size_bytes: 1024,
          consent_read_in_service: true,
          consent_publish_online: true,
        }),
        adminClient.from("testimonies").insert({
          author_name: `${E2E_PREFIX} Oversized Audio`,
          category: "Thanksgiving",
          title: `${E2E_PREFIX} Oversized Title`,
          body: null,
          submission_type: "audio",
          audio_storage_path: "audio/33333333-3333-4333-8333-333333333333.wav",
          audio_mime_type: "audio/wav",
          audio_duration_seconds: 30,
          audio_size_bytes: 3145729,
          consent_read_in_service: true,
          consent_publish_online: true,
        }),
        adminClient.from("testimonies").insert({
          author_name: `${E2E_PREFIX} Consent Mismatch`,
          category: "Thanksgiving",
          title: `${E2E_PREFIX} Consent Mismatch Title`,
          body: null,
          submission_type: "audio",
          audio_storage_path: "audio/44444444-4444-4444-8444-444444444444.wav",
          audio_mime_type: "audio/wav",
          audio_duration_seconds: 30,
          audio_size_bytes: 1024,
          consent_read_in_service: true,
          consent_publish_online: false,
          audio_public_consent: true,
        }),
      ]);

      expect(badPath.error?.code).toBe("23514");
      expect(oversizedAudio.error?.code).toBe("23514");
      expect(badAudioConsent.error?.code).toBe("23514");

      // Insert public-consented audio row and pastoral-only audio row
      const { error: seedErr } = await adminClient.from("testimonies").insert([
        {
          author_name: `${E2E_PREFIX} Public Voice Author`,
          category: "Thanksgiving",
          title: `${E2E_PREFIX} Approved Public Audio`,
          body: null,
          submission_type: "audio",
          audio_storage_path: publicAudioPath,
          audio_mime_type: "audio/wav",
          audio_duration_seconds: 65,
          audio_size_bytes: 1024,
          audio_public_consent: true,
          pulpit_summary: `${E2E_PREFIX} Public summary for audio testimony.`,
          is_anonymous: true,
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "approved",
          is_read_in_service: false,
        },
        {
          author_name: `${E2E_PREFIX} Pastoral Voice Author`,
          category: "Healing",
          title: `${E2E_PREFIX} Approved Pastoral Only Audio`,
          body: null,
          submission_type: "audio",
          audio_storage_path: pastoralAudioPath,
          audio_mime_type: "audio/wav",
          audio_duration_seconds: 110,
          audio_size_bytes: 2048,
          audio_public_consent: false,
          pulpit_summary: `${E2E_PREFIX} Summary only — voice stays private.`,
          is_anonymous: false,
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "approved",
          is_read_in_service: false,
        },
      ]);
      expect(seedErr).toBeNull();

      // Duplicate storage path MUST fail with 23505
      const dupPathInsert = await adminClient.from("testimonies").insert({
        author_name: `${E2E_PREFIX} Dup Audio`,
        category: "Healing",
        title: `${E2E_PREFIX} Dup Audio Title`,
        body: null,
        submission_type: "audio",
        audio_storage_path: publicAudioPath,
        audio_mime_type: "audio/wav",
        audio_duration_seconds: 65,
        audio_size_bytes: 1024,
        consent_read_in_service: true,
        consent_publish_online: true,
        status: "pending",
        is_read_in_service: false,
      });
      expect(dupPathInsert.error?.code).toBe("23505");

      // 5. Extended get_public_testimonies() masks duration/path & separates consent cleanly
      const { data: pubRows, error: rpcErr } = await anonClient.rpc(
        "get_public_testimonies",
        { p_limit: 100, p_offset: 0 }
      );
      expect(rpcErr).toBeNull();

      const pubAudioRow = (pubRows ?? []).find(
        (r) => r.title === `${E2E_PREFIX} Approved Public Audio`
      );
      const privAudioRow = (pubRows ?? []).find(
        (r) => r.title === `${E2E_PREFIX} Approved Pastoral Only Audio`
      );

      expect(pubAudioRow).toBeDefined();
      expect(pubAudioRow?.has_public_audio).toBe(true);
      expect(pubAudioRow?.audio_duration_seconds).toBe(65);
      expect(pubAudioRow?.display_name).toBe("Anonymous Member");
      expect("audio_storage_path" in (pubAudioRow ?? {})).toBe(false);
      expect("audio_mime_type" in (pubAudioRow ?? {})).toBe(false);
      expect("audio_size_bytes" in (pubAudioRow ?? {})).toBe(false);
      expect(JSON.stringify(pubAudioRow)).not.toContain(publicAudioPath);

      expect(privAudioRow).toBeDefined();
      expect(privAudioRow?.has_public_audio).toBe(false);
      expect(privAudioRow?.audio_duration_seconds).toBeNull();
      expect(JSON.stringify(privAudioRow)).not.toContain(pastoralAudioPath);

      // 6. Verify live enforcePublicRateLimit("testimony_audio_sign", 10, 900)
      const { enforcePublicRateLimit } = await import(
        "@/lib/security/rate-limit"
      );
      const prevSalt = process.env.RATE_LIMIT_SALT;
      const needsTempSalt =
        !prevSalt ||
        prevSalt.trim().length < 16 ||
        prevSalt.trim().startsWith("your-") ||
        prevSalt.trim().includes("replace-with-");
      if (needsTempSalt) {
        process.env.RATE_LIMIT_SALT =
          "vitest-rate-limit-salt-pealdguwxukufodoupbp";
      }
      const randBytes = randomBytes(8);
      const hextet = (offset: number) =>
        randBytes.readUInt16BE(offset).toString(16).padStart(4, "0");
      mockRateLimitIp = `2001:db8:cafe:1:${hextet(0)}:${hextet(2)}:${hextet(4)}:${hextet(6)}`;
      expect(isIP(mockRateLimitIp)).toBe(6);

      try {
        for (let i = 1; i <= 10; i += 1) {
          const res = await enforcePublicRateLimit(
            "testimony_audio_sign",
            10,
            900
          );
          expect(res).toEqual({ allowed: true, skipped: false });
        }
        const blocked = await enforcePublicRateLimit(
          "testimony_audio_sign",
          10,
          900
        );
        expect(blocked).toEqual({ allowed: false, skipped: false });
      } finally {
        if (needsTempSalt) {
          if (prevSalt === undefined) {
            delete process.env.RATE_LIMIT_SALT;
          } else {
            process.env.RATE_LIMIT_SALT = prevSalt;
          }
        }
      }
      // 7. Verify live 0013 constraints allow audio detachment in valid cases (a) & (b) and reject (c) atomically
      const detachSummaryPath = "audio/55555555-5555-4555-8555-555555555501.wav";
      const detachShortBodyPath = "audio/55555555-5555-4555-8555-555555555502.wav";
      const detachEmptyPath = "audio/55555555-5555-4555-8555-555555555503.wav";

      const { data: detachRows, error: detachSeedErr } = await adminClient
        .from("testimonies")
        .insert([
          {
            author_name: `${E2E_PREFIX} Detach Summary Only`,
            category: "Thanksgiving",
            title: `${E2E_PREFIX} Detach Summary Case`,
            body: null,
            submission_type: "audio",
            audio_storage_path: detachSummaryPath,
            audio_mime_type: "audio/wav",
            audio_duration_seconds: 25,
            audio_size_bytes: 1024,
            pulpit_summary: `${E2E_PREFIX} Preserved pulpit summary.`,
            consent_read_in_service: true,
            consent_publish_online: true,
            status: "approved",
          },
          {
            author_name: `${E2E_PREFIX} Detach Short Body`,
            category: "Thanksgiving",
            title: `${E2E_PREFIX} Detach Short Body Case`,
            body: "Praise God!",
            submission_type: "both",
            audio_storage_path: detachShortBodyPath,
            audio_mime_type: "audio/wav",
            audio_duration_seconds: 25,
            audio_size_bytes: 1024,
            pulpit_summary: null,
            consent_read_in_service: true,
            consent_publish_online: true,
            status: "approved",
          },
          {
            author_name: `${E2E_PREFIX} Detach Empty Blocked`,
            category: "Thanksgiving",
            title: `${E2E_PREFIX} Detach Empty Case`,
            body: null,
            submission_type: "audio",
            audio_storage_path: detachEmptyPath,
            audio_mime_type: "audio/wav",
            audio_duration_seconds: 25,
            audio_size_bytes: 1024,
            pulpit_summary: null,
            consent_read_in_service: true,
            consent_publish_online: true,
            status: "pending",
          },
        ])
        .select("id, title");

      expect(detachSeedErr).toBeNull();
      const detachPayload = {
        submission_type: "written",
        audio_storage_path: null,
        audio_mime_type: null,
        audio_duration_seconds: null,
        audio_size_bytes: null,
        audio_public_consent: false,
      };
      const summaryId = detachRows!.find((r) =>
        r.title.includes("Detach Summary Case")
      )!.id;
      const shortBodyId = detachRows!.find((r) =>
        r.title.includes("Detach Short Body Case")
      )!.id;
      const emptyId = detachRows!.find((r) =>
        r.title.includes("Detach Empty Case")
      )!.id;

      const [detachSummaryRes, detachShortBodyRes, detachEmptyRes] =
        await Promise.all([
          adminClient
            .from("testimonies")
            .update(detachPayload)
            .eq("id", summaryId)
            .eq("audio_storage_path", detachSummaryPath)
            .select("submission_type, body, pulpit_summary, audio_storage_path")
            .single(),
          adminClient
            .from("testimonies")
            .update(detachPayload)
            .eq("id", shortBodyId)
            .eq("audio_storage_path", detachShortBodyPath)
            .select("submission_type, body, pulpit_summary, audio_storage_path")
            .single(),
          adminClient
            .from("testimonies")
            .update(detachPayload)
            .eq("id", emptyId)
            .eq("audio_storage_path", detachEmptyPath),
        ]);

      expect(detachSummaryRes.error).toBeNull();
      expect(detachSummaryRes.data?.submission_type).toBe("written");
      expect(detachSummaryRes.data?.body).toBeNull();
      expect(detachSummaryRes.data?.pulpit_summary).toBe(
        `${E2E_PREFIX} Preserved pulpit summary.`
      );
      expect(detachSummaryRes.data?.audio_storage_path).toBeNull();

      expect(detachShortBodyRes.error).toBeNull();
      expect(detachShortBodyRes.data?.submission_type).toBe("written");
      expect(detachShortBodyRes.data?.body).toBe("Praise God!");
      expect(detachShortBodyRes.data?.audio_storage_path).toBeNull();

      expect(detachEmptyRes.error?.code).toBe("23514");
    } finally {
      await adminClient.storage
        .from("testimony-audio")
        .remove([probeStoragePath, publicAudioPath, pastoralAudioPath]);
      await cleanupE2EData(adminClient);
    }
  }, 20000);

  it("enforces Sprint 3C amen_reactions isolation (0014), forged amen_count block, atomic toggle_amen_reaction RPC, concurrency safety & delete cleanup", async () => {
    const runId = Date.now().toString(36);
    const voterA = "a".repeat(64);
    const voterB = "b".repeat(64);
    const voterC = "c".repeat(64);
    const fakeId = "00000000-0000-4000-8000-000000000000";

    // 1. Anon has ZERO access to amen_reactions, toggle_amen_reaction RPC, or UPDATE on sermons/testimonies
    const [
      anonSelectReactions,
      anonInsertReactions,
      anonUpdateReactions,
      anonDeleteReactions,
      anonToggleRpc,
      anonSermonUpdate,
      anonTestimonyUpdate,
      anonForgedAmenInsert,
    ] = await Promise.all([
      anonClient.from("amen_reactions").select("*").limit(1),
      anonClient.from("amen_reactions").insert({
        target_type: "sermon",
        target_id: fakeId,
        voter_hash: voterA,
      }),
      anonClient
        .from("amen_reactions")
        .update({ voter_hash: voterB })
        .eq("target_id", fakeId),
      anonClient.from("amen_reactions").delete().eq("target_id", fakeId),
      anonClient.rpc("toggle_amen_reaction", {
        p_target_type: "sermon",
        p_target_id: fakeId,
        p_voter_hash: voterA,
      }),
      anonClient.from("sermons").update({ amen_count: 999 }).eq("id", fakeId),
      anonClient
        .from("testimonies")
        .update({ amen_count: 999 })
        .eq("id", fakeId),
      anonClient.from("testimonies").insert({
        author_name: `${E2E_PREFIX} Forged Amen`,
        category: "Thanksgiving",
        title: `${E2E_PREFIX} Forged Amen Count`,
        body: `${E2E_PREFIX} Trying to forge initial amen_count > 0 must fail RLS.`,
        amen_count: 50,
        consent_read_in_service: true,
        consent_publish_online: true,
        status: "pending",
        is_read_in_service: false,
      }),
    ]);

    expect(anonSelectReactions.error?.code).toBe("42501");
    expect(anonInsertReactions.error?.code).toBe("42501");
    expect(anonUpdateReactions.error?.code).toBe("42501");
    expect(anonDeleteReactions.error?.code).toBe("42501");
    expect(anonToggleRpc.error?.code).toBe("42501");
    expect(anonSermonUpdate.error?.code).toBe("42501");
    expect(anonTestimonyUpdate.error?.code).toBe("42501");
    expect(anonForgedAmenInsert.error?.code).toBe("42501");

    let pubSermonId: string | null = null;
    let draftSermonId: string | null = null;
    let pubTestimonyId: string | null = null;
    let pendingTestimonyId: string | null = null;
    let serviceOnlyTestimonyId: string | null = null;

    try {
      const { data: sermonsSeg, error: segErr } = await adminClient
        .from("word_segments")
        .select("id")
        .eq("slug", "sermons")
        .single();
      expect(segErr).toBeNull();

      const { data: seededSermons, error: sermonSeedErr } = await adminClient
        .from("sermons")
        .insert([
          {
            segment_id: sermonsSeg!.id,
            title: `${E2E_PREFIX} Amen Pub Sermon ${runId}`,
            slug: `${E2E_SLUG_PREFIX}amen-pub-${runId}`,
            preacher: "Pastor",
            sermon_date: "2026-12-31",
            devotional_text: "Published sermon for Sprint 3C Amen RPC verification.",
            is_published: true,
          },
          {
            segment_id: sermonsSeg!.id,
            title: `${E2E_PREFIX} Amen Draft Sermon ${runId}`,
            slug: `${E2E_SLUG_PREFIX}amen-draft-${runId}`,
            preacher: "Pastor",
            sermon_date: "2026-12-31",
            devotional_text: "Draft sermon must not be toggleable via Amen RPC.",
            is_published: false,
          },
        ])
        .select("id, is_published");
      expect(sermonSeedErr).toBeNull();
      pubSermonId = seededSermons!.find((s) => s.is_published)!.id;
      draftSermonId = seededSermons!.find((s) => !s.is_published)!.id;

      const { data: seededTestimonies, error: testSeedErr } = await adminClient
        .from("testimonies")
        .insert([
          {
            author_name: `${E2E_PREFIX} Amen Pub Testimony`,
            category: "Healing",
            title: `${E2E_PREFIX} Amen Pub Testimony ${runId}`,
            body: `${E2E_PREFIX} Approved online testimony for Amen RPC verification.`,
            is_anonymous: true,
            consent_read_in_service: true,
            consent_publish_online: true,
            status: "approved",
          },
          {
            author_name: `${E2E_PREFIX} Amen Pending Testimony`,
            category: "Healing",
            title: `${E2E_PREFIX} Amen Pending Testimony ${runId}`,
            body: `${E2E_PREFIX} Pending testimony must return found=false.`,
            is_anonymous: false,
            consent_read_in_service: true,
            consent_publish_online: true,
            status: "pending",
          },
          {
            author_name: `${E2E_PREFIX} Amen Service Only`,
            category: "Healing",
            title: `${E2E_PREFIX} Amen Service Only ${runId}`,
            body: `${E2E_PREFIX} Approved pulpit-only testimony must return found=false.`,
            is_anonymous: false,
            consent_read_in_service: true,
            consent_publish_online: false,
            status: "approved",
          },
        ])
        .select("id, title");
      expect(testSeedErr).toBeNull();
      pubTestimonyId = seededTestimonies!.find((t) =>
        t.title.includes("Amen Pub Testimony")
      )!.id;
      pendingTestimonyId = seededTestimonies!.find((t) =>
        t.title.includes("Amen Pending Testimony")
      )!.id;
      serviceOnlyTestimonyId = seededTestimonies!.find((t) =>
        t.title.includes("Amen Service Only")
      )!.id;

      // 2. Non-public targets return found=false (anti-probing)
      const [draftProbe, pendingProbe, serviceOnlyProbe] = await Promise.all([
        adminClient.rpc("toggle_amen_reaction", {
          p_target_type: "sermon",
          p_target_id: draftSermonId,
          p_voter_hash: voterA,
        }),
        adminClient.rpc("toggle_amen_reaction", {
          p_target_type: "testimony",
          p_target_id: pendingTestimonyId,
          p_voter_hash: voterA,
        }),
        adminClient.rpc("toggle_amen_reaction", {
          p_target_type: "testimony",
          p_target_id: serviceOnlyTestimonyId,
          p_voter_hash: voterA,
        }),
      ]);
      expect(draftProbe.data).toEqual([
        { found: false, reacted: false, amen_count: 0 },
      ]);
      expect(pendingProbe.data).toEqual([
        { found: false, reacted: false, amen_count: 0 },
      ]);
      expect(serviceOnlyProbe.data).toEqual([
        { found: false, reacted: false, amen_count: 0 },
      ]);

      // 3. Atomic toggle on (0->1) and off (1->0) on published sermon
      const toggleOn = await adminClient.rpc("toggle_amen_reaction", {
        p_target_type: "sermon",
        p_target_id: pubSermonId,
        p_voter_hash: voterA,
      });
      expect(toggleOn.error).toBeNull();
      expect(toggleOn.data).toEqual([
        { found: true, reacted: true, amen_count: 1 },
      ]);

      const toggleOff = await adminClient.rpc("toggle_amen_reaction", {
        p_target_type: "sermon",
        p_target_id: pubSermonId,
        p_voter_hash: voterA,
      });
      expect(toggleOff.error).toBeNull();
      expect(toggleOff.data).toEqual([
        { found: true, reacted: false, amen_count: 0 },
      ]);

      // 4. Concurrent distinct voters on testimony -> exact amen_count = 2 (zero drift)
      const [c1, c2] = await Promise.all([
        adminClient.rpc("toggle_amen_reaction", {
          p_target_type: "testimony",
          p_target_id: pubTestimonyId,
          p_voter_hash: voterB,
        }),
        adminClient.rpc("toggle_amen_reaction", {
          p_target_type: "testimony",
          p_target_id: pubTestimonyId,
          p_voter_hash: voterC,
        }),
      ]);
      expect(c1.error).toBeNull();
      expect(c2.error).toBeNull();

      // Re-add voterA on sermon to verify sermon AFTER DELETE cleanup too
      await adminClient.rpc("toggle_amen_reaction", {
        p_target_type: "sermon",
        p_target_id: pubSermonId,
        p_voter_hash: voterA,
      });

      // Verify get_public_testimonies() returns updated amen_count = 2 with zero PII leak
      const { data: pubRows, error: rpcErr } = await anonClient.rpc(
        "get_public_testimonies",
        { p_limit: 100, p_offset: 0 }
      );
      expect(rpcErr).toBeNull();
      const matchedPub = (pubRows ?? []).find((r) => r.id === pubTestimonyId);
      expect(matchedPub).toBeDefined();
      expect(matchedPub?.amen_count).toBe(2);
      expect(matchedPub?.display_name).toBe("Anonymous Member");
      expect("author_name" in (matchedPub ?? {})).toBe(false);

      // 5. Deleting parent sermon and testimony triggers AFTER DELETE orphan cleanup
      await adminClient.from("sermons").delete().eq("id", pubSermonId);
      await adminClient.from("testimonies").delete().eq("id", pubTestimonyId);

      const { data: leftoverRows, error: leftoverErr } = await adminClient
        .from("amen_reactions")
        .select("target_id")
        .in("target_id", [pubSermonId, pubTestimonyId]);
      expect(leftoverErr).toBeNull();
      expect(leftoverRows ?? []).toHaveLength(0);
    } finally {
      await cleanupE2EData(adminClient);
    }
  }, 20000);
});
