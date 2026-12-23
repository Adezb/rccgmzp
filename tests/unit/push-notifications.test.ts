import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  composeEventPushDraft,
  composeSermonPushDraft,
  mapSegmentSlugToPushTopic,
} from "@/lib/push/topics";
import {
  broadcastNotificationSchema,
  buildCanonicalPushUrl,
  normalizeSafeParishPath,
} from "@/lib/validators/push";

vi.mock("server-only", () => ({}));

import {
  dispatchAndLogPushNotification,
  getOneSignalServerStatus,
  sendPushNotification,
} from "@/lib/push/onesignal";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

const VALID_APP_ID = "11111111-2222-4333-8444-555555555555";
const VALID_API_KEY = "os_v2_app_test_secret_key_for_unit_suite";

describe("Push URL validation & topic mapping", () => {
  it("normalizes safe relative parish paths and rejects external/open-redirect tricks", () => {
    expect(normalizeSafeParishPath("/")).toBe("/");
    expect(
      normalizeSafeParishPath("/sermons?segment=daily-devotionals")
    ).toBe("/sermons?segment=daily-devotionals");
    expect(normalizeSafeParishPath("/sermons/walking-in-grace")).toBe(
      "/sermons/walking-in-grace"
    );

    expect(normalizeSafeParishPath("https://evil.example/phish")).toBeNull();
    expect(normalizeSafeParishPath("//evil.example/phish")).toBeNull();
    expect(normalizeSafeParishPath("/\\evil.example")).toBeNull();
    expect(normalizeSafeParishPath("javascript:alert(1)")).toBeNull();
    expect(normalizeSafeParishPath("/sermons with spaces")).toBeNull();

    expect(buildCanonicalPushUrl("/events")).toBe("https://rccgmzp.com/events");
    expect(buildCanonicalPushUrl("//evil.example")).toBeNull();
  });

  it("validates broadcastNotificationSchema payloads and rejects unsafe destinations", () => {
    const valid = broadcastNotificationSchema.safeParse({
      topic: "announcements",
      title: "Sunday Service Reminder",
      body: "Join us at 7:30 AM or 9:45 AM at Mount Zion Parish.",
      target_path: "/events",
    });
    expect(valid.success).toBe(true);

    const badUrl = broadcastNotificationSchema.safeParse({
      topic: "events",
      title: "Programme Update",
      body: "Special parish programme details.",
      target_path: "https://external.invalid/redirect",
    });
    expect(badUrl.success).toBe(false);
  });

  it("maps Word & Devotionals segment slugs and composes concise drafts", () => {
    expect(mapSegmentSlugToPushTopic("daily-devotionals")).toBe(
      "daily_devotional"
    );
    expect(mapSegmentSlugToPushTopic("sermons")).toBe("sermons");
    expect(mapSegmentSlugToPushTopic("weekly-devotionals")).toBe("sermons");
    expect(mapSegmentSlugToPushTopic("youth-corner")).toBe("sermons");

    const dailyDraft = composeSermonPushDraft({
      segmentSlug: "daily-devotionals",
      title: "Walking in Victory Daily",
      preacher: "Pastor E.A. Adeboye",
      memoryVerse: "The LORD is my shepherd; I shall not want.",
      slug: "walking-in-victory-daily",
    });
    expect(dailyDraft.topic).toBe("daily_devotional");
    expect(dailyDraft.targetPath).toBe("/sermons/walking-in-victory-daily");
    expect(dailyDraft.body).toContain("The LORD is my shepherd");

    const eventDraft = composeEventPushDraft({
      title: "Annual Parish Thanksgiving",
      theme: "Entering New Horizons",
      startAtIso: "2026-12-27T09:00:00+01:00",
      location: "45 Yetunde Brown Street, Gbagada",
    });
    expect(eventDraft.topic).toBe("events");
    expect(eventDraft.targetPath).toBe("/events");
    expect(eventDraft.body).toContain("Theme: Entering New Horizons");
  });
});

describe("OneSignal REST client (sendPushNotification)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID = VALID_APP_ID;
    process.env.ONESIGNAL_REST_API_KEY = VALID_API_KEY;
    process.env.NEXT_PUBLIC_SITE_URL = "https://rccgmzp.com";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("skips cleanly when OneSignal credentials are absent", async () => {
    delete process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID;
    delete process.env.ONESIGNAL_REST_API_KEY;

    expect(getOneSignalServerStatus()).toEqual({
      configured: false,
      hasAppId: false,
      hasRestApiKey: false,
    });

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await sendPushNotification({
      topic: "all",
      title: "Test Alert",
      body: "Body copy for skipped delivery.",
      targetPath: "/",
    });

    expect(result.ok).toBe(false);
    expect(result.skipped).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends Total Subscriptions payload for topic 'all' with Authorization: Key and parish icons", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ id: "os-notif-1", recipients: 42 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendPushNotification({
      topic: "all",
      title: "Sunday Service Reminder",
      body: "Worship with us at 7:30 AM and 9:45 AM.",
      targetPath: "/",
    });

    expect(result).toEqual({
      ok: true,
      notificationId: "os-notif-1",
      recipients: 42,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.onesignal.com/notifications?c=push");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: `Key ${VALID_API_KEY}`,
      "Content-Type": "application/json; charset=utf-8",
    });

    const sentPayload = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(sentPayload.app_id).toBe(VALID_APP_ID);
    expect(sentPayload.included_segments).toEqual(["Total Subscriptions"]);
    expect(sentPayload.filters).toBeUndefined();
    expect(sentPayload.url).toBe("https://rccgmzp.com/");
    expect(sentPayload.chrome_web_icon).toBe(
      "https://rccgmzp.com/icons/icon-192.png"
    );
    expect(sentPayload.firefox_icon).toBe(
      "https://rccgmzp.com/icons/icon-192.png"
    );
  });

  it("sends tag filters for topic-targeted notifications", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ id: "os-notif-2", recipients: 18 }), {
          status: 200,
        })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendPushNotification({
      topic: "daily_devotional",
      title: "Open Heavens Today",
      body: "Read today's memory verse and devotional.",
      targetPath: "/sermons?segment=daily-devotionals",
    });

    expect(result.ok).toBe(true);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const sentPayload = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(sentPayload.included_segments).toBeUndefined();
    expect(sentPayload.filters).toEqual([
      {
        field: "tag",
        key: "topic_daily_devotional",
        relation: "=",
        value: "1",
      },
    ]);
    expect(sentPayload.url).toBe(
      "https://rccgmzp.com/sermons?segment=daily-devotionals"
    );
  });

  it("handles OneSignal 0-subscriber HTTP 200 response cleanly", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: "",
            errors: ["All included players are not subscribed"],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendPushNotification({
      topic: "events",
      title: "Youth Vigil",
      body: "Friday night prayer vigil at 10:00 PM.",
      targetPath: "/events",
    });

    expect(result.ok).toBe(true);
    expect(result.recipients).toBe(0);
    expect(result.warning).toContain("No active subscribers");
  });

  it("returns structured failure without throwing on HTTP 500 or network abort", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ errors: ["Internal Server Error"] }), {
            status: 500,
          })
      )
    );

    const httpErrResult = await sendPushNotification({
      topic: "sermons",
      title: "Sunday Sermon",
      body: "Listen to Sunday's message.",
      targetPath: "/sermons/grace",
    });
    expect(httpErrResult.ok).toBe(false);
    expect(httpErrResult.error).toContain("500");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("The operation was aborted due to timeout");
      })
    );

    const abortResult = await sendPushNotification({
      topic: "sermons",
      title: "Sunday Sermon",
      body: "Listen to Sunday's message.",
      targetPath: "/sermons/grace",
    });
    expect(abortResult.ok).toBe(false);
    expect(abortResult.error).toContain("timeout");
  });

  it("treats invalid HTTP 200 JSON body or empty id without zero-subscriber signal as failure, while preserving empty id + recipients=0 warning", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>bad gateway</html>", { status: 200 }))
    );

    const invalidBodyRes = await sendPushNotification({
      topic: "sermons",
      title: "Sunday Sermon",
      body: "Read Sunday's message.",
      targetPath: "/sermons/grace",
    });
    expect(invalidBodyRes.ok).toBe(false);
    expect(invalidBodyRes.error).toContain("invalid response body");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ id: "" }), { status: 200 }))
    );

    const emptyIdRes = await sendPushNotification({
      topic: "sermons",
      title: "Sunday Sermon",
      body: "Read Sunday's message.",
      targetPath: "/sermons/grace",
    });
    expect(emptyIdRes.ok).toBe(false);
    expect(emptyIdRes.error).toContain("empty notification ID");

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ id: "", recipients: 0 }), {
            status: 200,
          })
      )
    );

    const zeroRecipientsRes = await sendPushNotification({
      topic: "events",
      title: "Thanksgiving",
      body: "Sunday Thanksgiving service.",
      targetPath: "/events",
    });
    expect(zeroRecipientsRes.ok).toBe(true);
    expect(zeroRecipientsRes.notificationId).toBeNull();
    expect(zeroRecipientsRes.recipients).toBe(0);
    expect(zeroRecipientsRes.warning).toContain("No active subscribers");
  });

  it("reports audit insert errors via auditError without flipping accepted ok:true delivery to failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ id: "os-notif-ok", recipients: 25 }), {
            status: 200,
          })
      )
    );

    const mockSupabase = {
      from: () => ({
        insert: async () => ({
          error: { message: "RLS insert timeout" },
        }),
      }),
    } as unknown as Awaited<ReturnType<typeof createSupabaseServerClient>>;

    const result = await dispatchAndLogPushNotification(
      mockSupabase,
      "11111111-1111-4111-8111-111111111111",
      {
        topic: "announcements",
        title: "Sunday Service",
        body: "Join us at 7:30 AM and 9:45 AM.",
        targetPath: "/",
        sourceType: "manual",
        sourceId: null,
      }
    );

    expect(result.ok).toBe(true);
    expect(result.notificationId).toBe("os-notif-ok");
    expect(result.recipients).toBe(25);
    expect(result.auditError).toContain("RLS insert timeout");
  });
});
