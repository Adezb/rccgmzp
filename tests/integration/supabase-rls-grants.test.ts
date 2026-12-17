import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  cleanupE2EData,
  createTestSupabaseClients,
  E2E_PREFIX,
} from "../helpers/load-env";

describe("Live Supabase RLS, GRANT & get_public_testimonies RPC enforcement (pealdguwxukufodoupbp)", () => {
  const { anonClient, adminClient } = createTestSupabaseClients();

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
});
