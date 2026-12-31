import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireAmenKeyLock,
  AMEN_VISITOR_READY_SESSION_KEY,
  isAmenKeyPending,
  parseAmenCrossTabSync,
  releaseAmenKeyLock,
  resetAmenClientStateForTests,
  runWithVisitorBootstrap,
  setReactedAmen,
} from "@/lib/engagement/amen-storage";
import {
  hashClientIp,
  hashVoterIdentity,
} from "@/lib/security/rate-limit-helpers";
import {
  amenReactionSchema,
  isValidVisitorId,
  MZP_VISITOR_COOKIE_NAME,
  shouldUseSecureVisitorCookie,
} from "@/lib/validators/reaction";

const mockEnforcePublicRateLimit = vi.fn();
const mockResolveReactionVoterSecret = vi.fn();
const mockRpc = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  enforcePublicRateLimit: (...args: unknown[]) =>
    mockEnforcePublicRateLimit(...args),
  resolveReactionVoterSecret: () => mockResolveReactionVoterSecret(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
  }),
}));

describe("amen reaction validation, hashing, cookie rules & POST /api/reactions/amen", () => {
  const validSermonId = "11111111-1111-4111-8111-111111111111";
  const validVisitorId = "22222222-2222-4222-8222-222222222222";
  const testSalt = "unit-test-reaction-salt-64-chars-long-enough";

  beforeEach(() => {
    vi.clearAllMocks();
    mockEnforcePublicRateLimit.mockResolvedValue({
      allowed: true,
      skipped: false,
    });
    mockResolveReactionVoterSecret.mockReturnValue(testSalt);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("validates payload schema and strict UUIDv4 visitor IDs", () => {
    expect(
      amenReactionSchema.safeParse({
        targetType: "sermon",
        targetId: validSermonId,
      }).success
    ).toBe(true);
    expect(
      amenReactionSchema.safeParse({
        targetType: "testimony",
        targetId: validSermonId,
      }).success
    ).toBe(true);
    expect(
      amenReactionSchema.safeParse({
        targetType: "event",
        targetId: validSermonId,
      }).success
    ).toBe(false);
    expect(
      amenReactionSchema.safeParse({
        targetType: "sermon",
        targetId: "not-a-uuid",
      }).success
    ).toBe(false);

    expect(isValidVisitorId(validVisitorId)).toBe(true);
    expect(isValidVisitorId(validVisitorId.toUpperCase())).toBe(true);
    // Reject non-v4 UUIDs and malformed values
    expect(isValidVisitorId("22222222-2222-1222-8222-222222222222")).toBe(false);
    expect(isValidVisitorId("invalid")).toBe(false);
    expect(isValidVisitorId(null)).toBe(false);
  });

  it("computes deterministic, domain-separated 64-char hex HMAC voter hashes", () => {
    const h1 = hashVoterIdentity(validVisitorId, testSalt);
    const h2 = hashVoterIdentity(`  ${validVisitorId.toUpperCase()} `, testSalt);
    const ipHash = hashClientIp(validVisitorId, testSalt);

    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(ipHash);
  });

  it("applies deterministic Secure cookie rules across Vercel, prod, loopback HTTP, and dev", () => {
    // VERCEL=1 forces Secure unconditionally
    expect(
      shouldUseSecureVisitorCookie({
        vercelEnv: "1",
        nodeEnv: "development",
        protocol: "http:",
        host: "localhost:3070",
      })
    ).toBe(true);

    // Non-Vercel production on real domain forces Secure even if protocol is http
    expect(
      shouldUseSecureVisitorCookie({
        nodeEnv: "production",
        protocol: "http:",
        host: "rccgmzp.com",
      })
    ).toBe(true);

    // Non-Vercel production on local loopback HTTP allows cookie persistence (Playwright E2E)
    for (const host of ["localhost:3070", "127.0.0.1:3070", "[::1]:3070"]) {
      expect(
        shouldUseSecureVisitorCookie({
          nodeEnv: "production",
          protocol: "http:",
          host,
        })
      ).toBe(false);
    }

    // Loopback with HTTPS sets Secure
    expect(
      shouldUseSecureVisitorCookie({
        nodeEnv: "production",
        protocol: "http:",
        forwardedProto: "https",
        host: "localhost:3070",
      })
    ).toBe(true);

    // Non-production dev returns false
    expect(
      shouldUseSecureVisitorCookie({
        nodeEnv: "development",
        protocol: "http:",
        host: "localhost:3000",
      })
    ).toBe(false);
  });

  it("handles 400, 429, 503 fail-closed in production, 404 anti-probing, and 200 with mzp_vid cookie", async () => {
    const { POST } = await import("@/app/api/reactions/amen/route");

    // 1. Invalid JSON -> 400
    const badJsonRes = await POST(
      new NextRequest("http://localhost:3070/api/reactions/amen", {
        method: "POST",
        body: "{bad",
      })
    );
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.headers.get("cache-control")).toBe("no-store");

    // 2. Invalid schema -> 400
    const badSchemaRes = await POST(
      new NextRequest("http://localhost:3070/api/reactions/amen", {
        method: "POST",
        body: JSON.stringify({ targetType: "invalid", targetId: "nope" }),
      })
    );
    expect(badSchemaRes.status).toBe(400);

    // 3. Rate-limited -> 429
    mockEnforcePublicRateLimit.mockResolvedValueOnce({
      allowed: false,
      skipped: false,
    });
    const rateLimitedRes = await POST(
      new NextRequest("http://localhost:3070/api/reactions/amen", {
        method: "POST",
        body: JSON.stringify({ targetType: "sermon", targetId: validSermonId }),
      })
    );
    expect(rateLimitedRes.status).toBe(429);

    // 4. Production fail-closed when skipped=true -> 503
    vi.stubEnv("NODE_ENV", "production");
    mockEnforcePublicRateLimit.mockResolvedValueOnce({
      allowed: true,
      skipped: true,
    });
    const prodSkipRes = await POST(
      new NextRequest("http://localhost:3070/api/reactions/amen", {
        method: "POST",
        body: JSON.stringify({ targetType: "sermon", targetId: validSermonId }),
      })
    );
    expect(prodSkipRes.status).toBe(503);

    // 5. Production fail-closed when misconfigured=true -> 503
    mockEnforcePublicRateLimit.mockResolvedValueOnce({
      allowed: false,
      skipped: false,
      misconfigured: true,
    });
    const misconfigRes = await POST(
      new NextRequest("http://localhost:3070/api/reactions/amen", {
        method: "POST",
        body: JSON.stringify({ targetType: "sermon", targetId: validSermonId }),
      })
    );
    expect(misconfigRes.status).toBe(503);

    // 6. Anti-probing (!found) -> 404
    mockRpc.mockResolvedValueOnce({
      data: [{ found: false, reacted: false, amen_count: 0 }],
      error: null,
    });
    const notFoundRes = await POST(
      new NextRequest("http://localhost:3070/api/reactions/amen", {
        method: "POST",
        body: JSON.stringify({ targetType: "sermon", targetId: validSermonId }),
      })
    );
    expect(notFoundRes.status).toBe(404);
    expect(mockRevalidatePath).not.toHaveBeenCalled();

    // 7. Success without cookie -> 200, sets HttpOnly mzp_vid cookie, revalidates sermon paths
    mockRpc.mockResolvedValueOnce({
      data: [{ found: true, reacted: true, amen_count: 3 }],
      error: null,
    });
    const okRes = await POST(
      new NextRequest("http://localhost:3070/api/reactions/amen", {
        method: "POST",
        headers: { host: "localhost:3070" },
        body: JSON.stringify({ targetType: "sermon", targetId: validSermonId }),
      })
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ reacted: true, amenCount: 3 });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/sermons");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/sermons/[slug]", "page");
    const setCookie = okRes.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${MZP_VISITOR_COOKIE_NAME}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");

    // 8. Success with existing valid cookie -> reuses it, does NOT reset Set-Cookie, revalidates /testimonies
    mockRevalidatePath.mockClear();
    mockRpc.mockResolvedValueOnce({
      data: [{ found: true, reacted: false, amen_count: 2 }],
      error: null,
    });
    const reuseRes = await POST(
      new NextRequest("http://localhost:3070/api/reactions/amen", {
        method: "POST",
        headers: {
          cookie: `${MZP_VISITOR_COOKIE_NAME}=${validVisitorId}`,
          host: "rccgmzp.com",
        },
        body: JSON.stringify({
          targetType: "testimony",
          targetId: validSermonId,
        }),
      })
    );
    expect(reuseRes.status).toBe(200);
    expect(await reuseRes.json()).toEqual({ reacted: false, amenCount: 2 });
    expect(reuseRes.headers.get("set-cookie")).toBeNull();
    expect(mockRevalidatePath).toHaveBeenCalledWith("/testimonies");
    expect(mockRpc).toHaveBeenLastCalledWith("toggle_amen_reaction", {
      p_target_type: "testimony",
      p_target_id: validSermonId,
      p_voter_hash: hashVoterIdentity(validVisitorId, testSalt),
    });
  });

  it("shares per-key pending locks across buttons, keeps distinct keys independent, and parses cross-tab sync payloads", () => {
    resetAmenClientStateForTests();
    const sermonKey = `sermon:${validSermonId}`;
    const testimonyKey = `testimony:${validSermonId}`;

    expect(acquireAmenKeyLock(sermonKey)).toBe(true);
    expect(isAmenKeyPending(sermonKey)).toBe(true);
    // Duplicate instance for same reactionKey is blocked
    expect(acquireAmenKeyLock(sermonKey)).toBe(false);
    // Different target remains independent
    expect(acquireAmenKeyLock(testimonyKey)).toBe(true);
    expect(isAmenKeyPending(testimonyKey)).toBe(true);

    releaseAmenKeyLock(sermonKey);
    expect(isAmenKeyPending(sermonKey)).toBe(false);
    expect(isAmenKeyPending(testimonyKey)).toBe(true);
    releaseAmenKeyLock(testimonyKey);

    expect(
      parseAmenCrossTabSync(
        JSON.stringify({
          key: sermonKey,
          reacted: true,
          amenCount: 7,
          ts: 123456,
        })
      )
    ).toEqual({ key: sermonKey, reacted: true, amenCount: 7, ts: 123456 });
    expect(parseAmenCrossTabSync("{\"key\":\"bad:1\"}")).toBeNull();
  });

  it("serializes concurrent first-visit Amen requests until cookie bootstrap succeeds, then allows parallel calls", async () => {
    resetAmenClientStateForTests();
    const events: string[] = [];
    let releaseFirst!: () => void;

    const firstDone = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const p1 = runWithVisitorBootstrap(async () => {
      events.push("start-1");
      await firstDone;
      events.push("end-1");
      return { ok: true, value: "one" };
    });

    const p2 = runWithVisitorBootstrap(async () => {
      events.push("start-2");
      return { ok: true, value: "two" };
    });

    await Promise.resolve();
    await Promise.resolve();
    // Second request across a different target MUST wait for first-visit bootstrap
    expect(events).toEqual(["start-1"]);

    releaseFirst();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe("one");
    expect(r2).toBe("two");
    expect(events).toEqual(["start-1", "end-1", "start-2"]);

    // Subsequent requests after bootstrap completes proceed concurrently
    let releaseThird!: () => void;
    const thirdDone = new Promise<void>((resolve) => {
      releaseThird = resolve;
    });
    const postEvents: string[] = [];
    const p3 = runWithVisitorBootstrap(async () => {
      postEvents.push("start-3");
      await thirdDone;
      return { ok: true, value: "three" };
    });
    const p4 = runWithVisitorBootstrap(async () => {
      postEvents.push("start-4");
      return { ok: true, value: "four" };
    });
    expect(postEvents).toEqual(["start-3", "start-4"]);
    releaseThird();
    expect(await Promise.all([p3, p4])).toEqual(["three", "four"]);
  });

  it("does not treat optimistic mzp_amen_reacted_v1 entries as confirmed visitor bootstrap completion", async () => {
    resetAmenClientStateForTests();
    const makeStore = (): Storage => {
      const map = new Map<string, string>();
      return {
        get length() {
          return map.size;
        },
        clear() {
          map.clear();
        },
        getItem(k: string) {
          return map.get(k) ?? null;
        },
        key(i: number) {
          return Array.from(map.keys())[i] ?? null;
        },
        removeItem(k: string) {
          map.delete(k);
        },
        setItem(k: string, v: string) {
          map.set(k, v);
        },
      };
    };

    const localStorageMock = makeStore();
    const sessionStorageMock = makeStore();
    const originalWindow = globalThis.window;
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: localStorageMock,
        sessionStorage: sessionStorageMock,
      },
      configurable: true,
    });

    try {
      // Simulate AmenButton writing optimistic state BEFORE fetch resolves.
      setReactedAmen(`sermon:${validSermonId}`, true);
      expect(sessionStorageMock.getItem(AMEN_VISITOR_READY_SESSION_KEY)).toBeNull();

      const events: string[] = [];
      let releaseFirst!: () => void;
      const firstDone = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });

      const p1 = runWithVisitorBootstrap(async () => {
        events.push("start-1");
        await firstDone;
        events.push("end-1");
        return { ok: true, value: "one" };
      });

      const p2 = runWithVisitorBootstrap(async () => {
        events.push("start-2");
        return { ok: true, value: "two" };
      });

      await Promise.resolve();
      await Promise.resolve();
      // Even with an optimistic reacted entry present, the second task MUST wait.
      expect(events).toEqual(["start-1"]);
      expect(sessionStorageMock.getItem(AMEN_VISITOR_READY_SESSION_KEY)).toBeNull();

      releaseFirst();
      expect(await Promise.all([p1, p2])).toEqual(["one", "two"]);
      expect(events).toEqual(["start-1", "end-1", "start-2"]);
      expect(sessionStorageMock.getItem(AMEN_VISITOR_READY_SESSION_KEY)).toBe("1");
    } finally {
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
      });
    }
  });
});
