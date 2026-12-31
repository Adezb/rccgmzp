import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import {
  createVerificationCoordinator,
  subscribeToActivatedController,
  type MinimalServiceWorkerContainerLike,
  type MinimalServiceWorkerLike,
} from "@/components/sermons/RecentOfflineReadings";

interface StoredCacheEntry {
  url: string;
  status: number;
  headers: [string, string][];
  body: string;
}

function normalizeUrl(input: string | URL | { url?: string }): string {
  const raw =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : String(input?.url ?? "");
  return new URL(raw, "https://rccgmzp.com").href;
}

function createBasicResponse(
  body: string,
  options: { status?: number; headers?: HeadersInit } = {}
): Response {
  const res = new Response(body, {
    status: options.status ?? 200,
    headers: options.headers,
  });
  const clone = () =>
    createBasicResponse(body, {
      status: res.status,
      headers: Array.from(res.headers.entries()),
    });
  Object.defineProperty(res, "type", { value: "basic" });
  Object.defineProperty(res, "clone", { value: clone });
  return res;
}

function createMemoryCacheStorage(options?: {
  onPut?: (cacheName: string, url: string) => void;
}) {
  const store = new Map<string, Map<string, StoredCacheEntry>>();

  function getOrCreateMap(cacheName: string) {
    let map = store.get(cacheName);
    if (!map) {
      map = new Map();
      store.set(cacheName, map);
    }
    return map;
  }

  function makeCache(cacheName: string) {
    const entries = getOrCreateMap(cacheName);
    return {
      async match(requestOrUrl: string | URL | { url?: string }) {
        const key = normalizeUrl(requestOrUrl);
        const found = entries.get(key);
        if (!found) return undefined;
        return createBasicResponse(found.body, {
          status: found.status,
          headers: found.headers,
        });
      },
      async put(
        requestOrUrl: string | URL | { url?: string },
        response: Response
      ) {
        const key = normalizeUrl(requestOrUrl);
        options?.onPut?.(cacheName, key);
        const body = await response.clone().text();
        entries.set(key, {
          url: key,
          status: response.status,
          headers: Array.from(response.headers.entries()),
          body,
        });
      },
      async delete(requestOrUrl: string | URL | { url?: string }) {
        return entries.delete(normalizeUrl(requestOrUrl));
      },
      async keys() {
        return Array.from(entries.keys()).map((url) => ({ url }));
      },
    };
  }

  return {
    async open(cacheName: string) {
      return makeCache(cacheName);
    },
    async has(cacheName: string) {
      return store.has(cacheName);
    },
    async keys() {
      return Array.from(store.keys());
    },
    async delete(cacheName: string) {
      return store.delete(cacheName);
    },
    dumpKeys(cacheName: string) {
      return Array.from(store.get(cacheName)?.keys() ?? []);
    },
  };
}

function loadServiceWorkerHarness(options: {
  caches: ReturnType<typeof createMemoryCacheStorage>;
  fetchImpl: (
    input: string | URL | { url?: string },
    init?: RequestInit
  ) => Promise<Response>;
  openClients?: Array<{ id: string; postMessage?: (data: unknown) => void }>;
}) {
  const swPath = path.resolve(process.cwd(), "public/sw.js");
  const swSource = fs.readFileSync(swPath, "utf8");

  const listeners = new Map<string, Array<(event: unknown) => void>>();
  const selfObj = {
    location: { origin: "https://rccgmzp.com" },
    skipWaiting: vi.fn(async () => undefined),
    clients: {
      claim: vi.fn(async () => undefined),
      matchAll: vi.fn(async () =>
        (options.openClients ?? []).map((client) => ({ ...client }))
      ),
    },
    addEventListener(type: string, handler: (event: unknown) => void) {
      const list = listeners.get(type) ?? [];
      list.push(handler);
      listeners.set(type, list);
    },
  };

  class MockRequest {
    url: string;
    method: string;
    mode: string;
    headers: Headers;
    constructor(
      input: string | { url: string; method?: string; mode?: string; headers?: HeadersInit },
      init?: { method?: string; mode?: string; headers?: HeadersInit }
    ) {
      if (typeof input === "string") {
        this.url = new URL(input, "https://rccgmzp.com").href;
        this.method = init?.method ?? "GET";
        this.mode = init?.mode ?? "cors";
        this.headers = new Headers(init?.headers);
      } else {
        this.url = new URL(input.url, "https://rccgmzp.com").href;
        this.method = init?.method ?? input.method ?? "GET";
        this.mode = init?.mode ?? input.mode ?? "cors";
        this.headers = new Headers(init?.headers ?? input.headers);
      }
    }
  }

  const context = {
    self: selfObj,
    caches: options.caches,
    fetch: options.fetchImpl,
    Request: MockRequest,
    Response,
    Headers,
    AbortController,
    URL,
    URLSearchParams,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Promise,
    Error,
    RegExp,
    encodeURIComponent,
    setTimeout,
    clearTimeout,
    console,
  };

  vm.runInNewContext(swSource, context);

  async function runLifecycle(type: "install" | "activate") {
    const handlers = listeners.get(type) ?? [];
    for (const handler of handlers) {
      const pending: Promise<unknown>[] = [];
      handler({
        waitUntil(p: Promise<unknown>) {
          pending.push(p);
        },
      });
      await Promise.all(pending);
    }
  }

  const pendingBackground: Promise<unknown>[] = [];

  async function dispatchFetch(req: {
    url: string;
    method?: string;
    mode?: string;
    headers?: HeadersInit;
  }): Promise<Response | undefined> {
    const handlers = listeners.get("fetch") ?? [];
    let responsePromise: Promise<Response> | undefined;
    for (const handler of handlers) {
      handler({
        request: new MockRequest(req),
        waitUntil(p: Promise<unknown>) {
          pendingBackground.push(p);
        },
        respondWith(p: Promise<Response>) {
          responsePromise = p;
        },
      });
    }
    return responsePromise;
  }

  async function flushBackground() {
    while (pendingBackground.length > 0) {
      const batch = pendingBackground.splice(0);
      await Promise.allSettled(batch);
    }
  }

  async function dispatchMessage(data: unknown, sourceId?: string) {
    const handlers = listeners.get("message") ?? [];
    const pending: Promise<unknown>[] = [];
    for (const handler of handlers) {
      handler({
        data,
        source: sourceId ? { id: sourceId } : null,
        ports: [],
        waitUntil(p: Promise<unknown>) {
          pending.push(p);
        },
      });
    }
    await Promise.all(pending);
  }

  return {
    runLifecycle,
    dispatchFetch,
    dispatchMessage,
    flushBackground,
    selfObj,
  };
}

describe("public/sw.js core route warming & resilient legacy migration", () => {
  it("warms v4 /sermons hub and /welcome before deleting v3 caches even without reload or WARM_CORE_ASSETS", async () => {
    const caches = createMemoryCacheStorage();
    const p3 = await caches.open("mzp-pages-v3");
    const s3 = await caches.open("mzp-static-v3");

    await p3.put(
      "/sermons",
      createBasicResponse("<html><body>Legacy Hub v3</body></html>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    await p3.put(
      "/sermons/legacy-word",
      createBasicResponse(
        '<html><head><script src="/_next/static/chunks/legacy-word.js"></script></head><body>Legacy Word</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await p3.put(
      "/sermons?segment=daily-devotionals",
      createBasicResponse("<html><body>Legacy Segment</body></html>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    await s3.put(
      "/_next/static/chunks/legacy-word.js",
      createBasicResponse("console.log('legacy-word');", {
        headers: { "content-type": "application/javascript" },
      })
    );

    let networkOnline = true;
    const sw = loadServiceWorkerHarness({
      caches,
      async fetchImpl(input) {
        if (!networkOnline) {
          throw new Error("Offline");
        }
        const url = new URL(normalizeUrl(input));
        if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/images/") || url.pathname === "/manifest.webmanifest") {
          return createBasicResponse("/* asset */", {
            headers: { "content-type": "application/javascript" },
          });
        }
        return createBasicResponse(
          `<html><head><link rel="stylesheet" href="/_next/static/css/app-v4.css"/></head><body>Fresh v4: ${url.pathname}</body></html>`,
          { headers: { "content-type": "text/html; charset=utf-8" } }
        );
      },
    });

    await sw.runLifecycle("install");
    await sw.runLifecycle("activate");

    expect(await caches.has("mzp-pages-v3")).toBe(false);
    expect(await caches.has("mzp-static-v3")).toBe(false);

    const p4 = await caches.open("mzp-pages-v4");
    const s4 = await caches.open("mzp-static-v4");

    const v4SermonsHub = await p4.match("/sermons");
    expect(v4SermonsHub).toBeDefined();
    expect(await v4SermonsHub!.text()).toContain("Fresh v4: /sermons");

    expect(await p4.match("/welcome")).toBeDefined();
    expect(await p4.match("/sermons/legacy-word")).toBeDefined();
    expect(await p4.match("/sermons?segment=daily-devotionals")).toBeDefined();
    expect(await s4.match("/_next/static/chunks/legacy-word.js")).toBeDefined();

    // Open v3 tab remains offline-capable on /sermons in v4 without having reloaded
    networkOnline = false;
    const offlineHubResponse = await sw.dispatchFetch({
      url: "https://rccgmzp.com/sermons",
      method: "GET",
      mode: "navigate",
      headers: { Accept: "text/html" },
    });
    expect(offlineHubResponse?.status).toBe(200);
    expect(await offlineHubResponse!.text()).toContain("Fresh v4: /sermons");
  });

  it("preserves legacy source caches when a sermon migration write fails after the first succeeds, and serves untouched legacy sermon & assets offline", async () => {
    let sermonMigrationWrites = 0;
    const caches = createMemoryCacheStorage({
      onPut(cacheName, url) {
        if (cacheName !== "mzp-pages-v4") return;
        const pathname = new URL(url).pathname;
        if (pathname.startsWith("/sermons/")) {
          sermonMigrationWrites += 1;
          if (sermonMigrationWrites >= 2) {
            throw new Error("QuotaExceededError: cache full");
          }
        }
      },
    });

    const p3 = await caches.open("mzp-pages-v3");
    const s3 = await caches.open("mzp-static-v3");

    await p3.put(
      "/sermons/first-sermon",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/s1.js"></script><body>First</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await p3.put(
      "/sermons/second-sermon",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/s2.js"></script><body>Second Legacy</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await p3.put(
      "/sermons/third-sermon",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/s3.js"></script><body>Third Legacy</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await s3.put(
      "/_next/static/chunks/s1.js",
      createBasicResponse("console.log('s1');", {
        headers: { "content-type": "application/javascript" },
      })
    );
    await s3.put(
      "/_next/static/chunks/s2.js",
      createBasicResponse("console.log('s2');", {
        headers: { "content-type": "application/javascript" },
      })
    );
    await s3.put(
      "/_next/static/chunks/s3.js",
      createBasicResponse("console.log('s3');", {
        headers: { "content-type": "application/javascript" },
      })
    );

    let networkOnline = true;
    const sw = loadServiceWorkerHarness({
      caches,
      async fetchImpl(input) {
        if (!networkOnline) {
          throw new Error("Offline");
        }
        const url = new URL(normalizeUrl(input));
        if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/images/") || url.pathname === "/manifest.webmanifest") {
          return createBasicResponse("/* v4 asset */", {
            headers: { "content-type": "application/javascript" },
          });
        }
        return createBasicResponse(`<html><body>${url.pathname}</body></html>`, {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      },
    });

    await sw.runLifecycle("install");
    await sw.runLifecycle("activate");

    // Partial failure MUST preserve mzp-pages-v3 & mzp-static-v3 instead of deleting them
    expect(await caches.has("mzp-pages-v3")).toBe(true);
    expect(await caches.has("mzp-static-v3")).toBe(true);

    const p4 = await caches.open("mzp-pages-v4");
    expect(await p4.match("/sermons/first-sermon")).toBeDefined();
    expect(await p4.match("/sermons/second-sermon")).toBeUndefined();

    // Untouched legacy sermon and its static asset remain available offline via fallback
    networkOnline = false;
    const secondRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/sermons/second-sermon",
      method: "GET",
      mode: "navigate",
      headers: { Accept: "text/html" },
    });
    expect(secondRes?.status).toBe(200);
    expect(await secondRes!.text()).toContain("Second Legacy");

    const secondAsset = await sw.dispatchFetch({
      url: "https://rccgmzp.com/_next/static/chunks/s2.js",
      method: "GET",
      mode: "no-cors",
    });
    expect(secondAsset?.status).toBe(200);
    expect(await secondAsset!.text()).toContain("s2");
  });

  it("prioritizes exact legacy segment URL over current hub pathname fallback while keeping current hub fallback for uncached URLs", async () => {
    const caches = createMemoryCacheStorage();
    const p4 = await caches.open("mzp-pages-v4");
    const p3 = await caches.open("mzp-pages-v3");

    await p4.put(
      "/sermons",
      createBasicResponse("<html><body>Current v4 Hub</body></html>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    await p3.put(
      "/sermons?segment=daily-devotionals",
      createBasicResponse("<html><body>Legacy Daily Segment</body></html>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );

    const sw = loadServiceWorkerHarness({
      caches,
      async fetchImpl() {
        throw new Error("Offline");
      },
    });

    const segmentRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/sermons?segment=daily-devotionals",
      method: "GET",
      mode: "navigate",
      headers: { Accept: "text/html" },
    });
    expect(segmentRes?.status).toBe(200);
    expect(await segmentRes!.text()).toContain("Legacy Daily Segment");

    const uncachedSegmentRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/sermons?segment=missing-seg",
      method: "GET",
      mode: "navigate",
      headers: { Accept: "text/html" },
    });
    expect(uncachedSegmentRes?.status).toBe(200);
    expect(await uncachedSegmentRes!.text()).toContain("Current v4 Hub");
  });

  it("restores genuine v3 /sermons hub with pre-upgrade v3 JS, retains v3 page/static caches until fresh HTML + assets replace it, and preserves indirect bundles", async () => {
    const caches = createMemoryCacheStorage();
    const p4 = await caches.open("mzp-pages-v4");
    const p3 = await caches.open("mzp-pages-v3");
    const s3 = await caches.open("mzp-static-v3");

    // Pre-seed an incomplete v4 hub referencing an asset missing from both v4 static and offline network
    await p4.put(
      "/sermons",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/broken-v4.js"></script><body>Incomplete v4 Hub</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    // Genuine pre-upgrade v3 HTML referencing a v3 JS bundle that queries v3 cache names directly
    await p3.put(
      "/sermons",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/hub-v3.js"></script><body>Complete Legacy v3 Hub</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await p3.put(
      "/sermons/v3-devotional",
      createBasicResponse("<html><body>V3 Offline Reading</body></html>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    const legacyClientScript = `
      (async function readOfflineReadingsV3() {
        const p3 = await caches.open("mzp-pages-v3");
        const s3 = await caches.open("mzp-static-v3");
        const reading = await p3.match("/sermons/v3-devotional");
        const chunk = await s3.match("/_next/static/chunks/hub-v3.js");
        return Boolean(reading && chunk);
      })();
    `;
    await s3.put(
      "/_next/static/chunks/hub-v3.js",
      createBasicResponse(legacyClientScript, {
        headers: { "content-type": "application/javascript" },
      })
    );
    // Indirect runtime chunk & font NOT listed in HTML
    await s3.put(
      "/_next/static/chunks/indirect-runtime.js",
      createBasicResponse("console.log('indirect-chunk');", {
        headers: { "content-type": "application/javascript" },
      })
    );
    await s3.put(
      "/_next/static/media/display-font.woff2",
      createBasicResponse("woff2-bytes", {
        headers: { "content-type": "font/woff2" },
      })
    );

    let mode: "offline" | "partial_online" | "full_online" = "offline";
    const sw = loadServiceWorkerHarness({
      caches,
      async fetchImpl(input) {
        if (mode === "offline") {
          throw new Error("Offline during upgrade");
        }
        const reqUrl = new URL(normalizeUrl(input));
        if (reqUrl.pathname === "/sermons") {
          return createBasicResponse(
            '<html><script src="/_next/static/chunks/fresh-hub-v4.js"></script><body>Fresh Complete v4 Hub</body></html>',
            { headers: { "content-type": "text/html; charset=utf-8" } }
          );
        }
        if (reqUrl.pathname === "/_next/static/chunks/fresh-hub-v4.js") {
          if (mode === "partial_online") {
            return createBasicResponse("Not Found", { status: 404 });
          }
          return createBasicResponse("console.log('fresh-hub-v4');", {
            headers: { "content-type": "application/javascript" },
          });
        }
        return createBasicResponse("/* ok */", {
          headers: { "content-type": "application/javascript" },
        });
      },
    });

    await sw.runLifecycle("activate");

    // Restored genuine v3 hub MUST keep mzp-pages-v3 & mzp-static-v3 alive while v3 HTML is served
    expect(await caches.has("mzp-pages-v3")).toBe(true);
    expect(await caches.has("mzp-static-v3")).toBe(true);

    const restoredHub = await p4.match("/sermons");
    expect(restoredHub).toBeDefined();
    expect(await restoredHub!.text()).toContain("Complete Legacy v3 Hub");

    // Pre-upgrade v3 JavaScript served from retained SW executes against v3 caches offline
    const hubScriptRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/_next/static/chunks/hub-v3.js",
      method: "GET",
      mode: "no-cors",
    });
    expect(hubScriptRes?.status).toBe(200);
    const v3JsSource = await hubScriptRes!.text();
    const canFindV3OfflineReading = await vm.runInNewContext(v3JsSource, {
      caches,
    });
    expect(canFindV3OfflineReading).toBe(true);

    const indirectAssetRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/_next/static/chunks/indirect-runtime.js",
      method: "GET",
      mode: "no-cors",
    });
    expect(indirectAssetRes?.status).toBe(200);
    expect(await indirectAssetRes!.text()).toContain("indirect-chunk");

    const fontAssetRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/_next/static/media/display-font.woff2",
      method: "GET",
      mode: "no-cors",
    });
    expect(fontAssetRes?.status).toBe(200);
    expect(await fontAssetRes!.text()).toContain("woff2-bytes");

    // Partial online navigation (HTML succeeds, fresh-hub-v4.js fails) MUST keep restored v3 hub & v3 caches
    mode = "partial_online";
    const partialNavRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/sermons",
      method: "GET",
      mode: "navigate",
      headers: { Accept: "text/html" },
    });
    await sw.flushBackground();
    expect(partialNavRes?.status).toBe(200);
    expect(await caches.has("mzp-pages-v3")).toBe(true);
    expect(await caches.has("mzp-static-v3")).toBe(true);
    expect(await (await p4.match("/sermons"))!.text()).toContain(
      "Complete Legacy v3 Hub"
    );

    // Full online navigation where fresh v4 HTML AND fresh-hub-v4.js both cache -> replaces hub & releases v3 caches
    mode = "full_online";
    await sw.dispatchFetch({
      url: "https://rccgmzp.com/sermons",
      method: "GET",
      mode: "navigate",
      headers: { Accept: "text/html" },
    });
    await sw.flushBackground();

    expect(await caches.has("mzp-pages-v3")).toBe(false);
    expect(await caches.has("mzp-static-v3")).toBe(false);
    expect(await (await p4.match("/sermons"))!.text()).toContain(
      "Fresh Complete v4 Hub"
    );
    const s4 = await caches.open("mzp-static-v4");
    expect(await s4.match("/_next/static/chunks/fresh-hub-v4.js")).toBeDefined();
  });

  it("returns Response.error() when RSC payload exists only in legacy mzp-rsc-v3 so Next.js falls back to cached HTML navigation cleanly", async () => {
    const caches = createMemoryCacheStorage();
    const rsc3 = await caches.open("mzp-rsc-v3");
    const rsc4 = await caches.open("mzp-rsc-v4");
    const p3 = await caches.open("mzp-pages-v3");

    await rsc3.put(
      "https://rccgmzp.com/__rsc__/sermons/v3-only?segment=daily",
      createBasicResponse('0:["retained-v3-rsc-payload"]', {
        headers: { "content-type": "text/x-component" },
      })
    );
    await p3.put(
      "/sermons/v3-only",
      createBasicResponse("<html><body>Retained v3 HTML</body></html>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    await rsc4.put(
      "https://rccgmzp.com/__rsc__/sermons/v4-current",
      createBasicResponse('0:["v4-current-rsc-payload"]', {
        headers: { "content-type": "text/x-component" },
      })
    );

    const openClients = [{ id: "tab-v3-open" }];
    const sw = loadServiceWorkerHarness({
      caches,
      openClients,
      async fetchImpl() {
        throw new Error("Offline");
      },
    });

    await sw.runLifecycle("activate");
    expect(await caches.has("mzp-rsc-v3")).toBe(true);

    // Cross-build v3-only RSC MUST return Response.error() so Next.js performs hard navigation to handleNavigation
    const legacyRscRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/sermons/v3-only?segment=daily&_rsc=xyz99",
      method: "GET",
      mode: "cors",
      headers: { RSC: "1" },
    });
    expect(legacyRscRes?.type).toBe("error");

    // Hard navigation fallback still serves migrated HTML cleanly
    const hardNavRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/sermons/v3-only",
      method: "GET",
      mode: "navigate",
      headers: { Accept: "text/html" },
    });
    expect(hardNavRes?.status).toBe(200);
    expect(await hardNavRes!.text()).toContain("Retained v3 HTML");

    // Current v4 RSC entry still resolves offline for non-prefetch navigation
    const currentRscRes = await sw.dispatchFetch({
      url: "https://rccgmzp.com/sermons/v4-current?_rsc=abc12",
      method: "GET",
      mode: "cors",
      headers: { RSC: "1" },
    });
    expect(currentRscRes?.status).toBe(200);
    expect(await currentRscRes!.text()).toContain("v4-current-rsc-payload");
  });

  it("copies eligible legacy /_next/static/* assets even when no legacy page cache exists", async () => {
    const caches = createMemoryCacheStorage();
    const s3 = await caches.open("mzp-static-v3");
    await s3.put(
      "/_next/static/chunks/standalone-chunk.js",
      createBasicResponse("console.log('standalone');", {
        headers: { "content-type": "application/javascript" },
      })
    );
    await s3.put(
      "/images/non-next-static.webp",
      createBasicResponse("img-bytes", {
        headers: { "content-type": "image/webp" },
      })
    );

    const sw = loadServiceWorkerHarness({
      caches,
      async fetchImpl() {
        throw new Error("Offline");
      },
    });

    await sw.runLifecycle("activate");

    expect(await caches.has("mzp-static-v3")).toBe(false);
    const s4 = await caches.open("mzp-static-v4");
    expect(
      await s4.match("/_next/static/chunks/standalone-chunk.js")
    ).toBeDefined();
    expect(await s4.match("/images/non-next-static.webp")).toBeUndefined();
  });

  it("re-requests client version acknowledgements after SW restart so upgraded tabs release legacy caches while silent v3 tabs retain them", async () => {
    const caches = createMemoryCacheStorage();
    const p3 = await caches.open("mzp-pages-v3");
    const s3 = await caches.open("mzp-static-v3");
    await p3.put(
      "/sermons/keep-alive",
      createBasicResponse("<html><body>Legacy Reading</body></html>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    await s3.put(
      "/_next/static/chunks/keep-alive.js",
      createBasicResponse("console.log('keep-alive');", {
        headers: { "content-type": "application/javascript" },
      })
    );

    const tabAMessages: unknown[] = [];
    const tabBMessages: unknown[] = [];
    const openClients = [
      { id: "tab-a", postMessage: (data: unknown) => tabAMessages.push(data) },
      { id: "tab-b", postMessage: (data: unknown) => tabBMessages.push(data) },
    ];

    // Simulate a fresh SW instance after idle restart (in-memory currentVersionClientIds is empty)
    const restartedSw = loadServiceWorkerHarness({
      caches,
      openClients,
      async fetchImpl() {
        throw new Error("Offline");
      },
    });

    // Tab B announces v4 -> SW discovers Tab A has not acked after restart, retains v3, and prompts Tab A
    await restartedSw.dispatchMessage(
      { type: "CLIENT_VERSION_HELLO", cacheVersion: "v4" },
      "tab-b"
    );
    expect(await caches.has("mzp-pages-v3")).toBe(true);
    expect(await caches.has("mzp-static-v3")).toBe(true);
    expect(tabAMessages).toEqual([
      { type: "REQUEST_CLIENT_VERSION", cacheVersion: "v4" },
    ]);
    expect(tabBMessages).toEqual([]);

    // Now Tab A responds with CLIENT_VERSION_HELLO v4 -> retained caches clean up cleanly
    await restartedSw.dispatchMessage(
      { type: "CLIENT_VERSION_HELLO", cacheVersion: "v4" },
      "tab-a"
    );
    expect(await caches.has("mzp-pages-v3")).toBe(false);
    expect(await caches.has("mzp-static-v3")).toBe(false);
  });

  it("retries failed legacy copies when migrationPreserveCacheNames has pending caches, retaining sources while failing and deleting once copies succeed", async () => {
    let shouldFailRetryAsset = true;
    const caches = createMemoryCacheStorage({
      onPut(cacheName, url) {
        if (
          shouldFailRetryAsset &&
          cacheName === "mzp-static-v4" &&
          new URL(url).pathname === "/_next/static/chunks/retry-asset.js"
        ) {
          throw new Error("QuotaExceededError: temporary static write failure");
        }
      },
    });

    const p3 = await caches.open("mzp-pages-v3");
    const s3 = await caches.open("mzp-static-v3");
    await p3.put(
      "/sermons/retry-target",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/retry-asset.js"></script><body>Retry Sermon</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await s3.put(
      "/_next/static/chunks/retry-asset.js",
      createBasicResponse("console.log('retry-asset');", {
        headers: { "content-type": "application/javascript" },
      })
    );

    const openClients = [{ id: "tab-v4" }];
    const sw = loadServiceWorkerHarness({
      caches,
      openClients,
      async fetchImpl() {
        throw new Error("Offline");
      },
    });

    // 1. Activation copy fails -> preserves both mzp-pages-v3 & mzp-static-v3
    await sw.runLifecycle("activate");
    expect(await caches.has("mzp-pages-v3")).toBe(true);
    expect(await caches.has("mzp-static-v3")).toBe(true);

    // 2. Client acks v4 while copy still fails -> re-runs migration and continues preserving sources
    await sw.dispatchMessage(
      { type: "CLIENT_VERSION_HELLO", cacheVersion: "v4" },
      "tab-v4"
    );
    expect(await caches.has("mzp-pages-v3")).toBe(true);
    expect(await caches.has("mzp-static-v3")).toBe(true);

    // 3. Static quota clears and cleanup runs again -> retries copy, copies retry-asset.js, and cleans up v3 sources
    shouldFailRetryAsset = false;
    await sw.dispatchMessage(
      { type: "CLIENT_VERSION_HELLO", cacheVersion: "v4" },
      "tab-v4"
    );
    expect(await caches.has("mzp-pages-v3")).toBe(false);
    expect(await caches.has("mzp-static-v3")).toBe(false);

    const s4 = await caches.open("mzp-static-v4");
    expect(await s4.match("/_next/static/chunks/retry-asset.js")).toBeDefined();
  });

  it("does not block activate on hanging network fetches and keeps migration local before clients.claim()", async () => {
    const caches = createMemoryCacheStorage();
    const p3 = await caches.open("mzp-pages-v3");
    const s3 = await caches.open("mzp-static-v3");

    await p3.put(
      "/sermons/offline-safe",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/local-only.js"></script><script src="/_next/static/chunks/uncached-missing.js"></script><body>Local Legacy Reading</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await s3.put(
      "/_next/static/chunks/local-only.js",
      createBasicResponse("console.log('local-only');", {
        headers: { "content-type": "application/javascript" },
      })
    );

    const fetchCalls: string[] = [];
    const sw = loadServiceWorkerHarness({
      caches,
      fetchImpl(input) {
        fetchCalls.push(normalizeUrl(input));
        return new Promise<Response>(() => {
          // Intentionally never settles to verify activate stays non-blocking on slow/hung networks
        });
      },
    });

    await expect(
      Promise.race([
        sw.runLifecycle("activate"),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error("activate hung on network fetch")),
            250
          )
        ),
      ])
    ).resolves.toBeUndefined();

    expect(fetchCalls).toEqual([]);
    expect(sw.selfObj.clients.claim).toHaveBeenCalledTimes(1);
    expect(await caches.has("mzp-pages-v3")).toBe(false);
    expect(await caches.has("mzp-static-v3")).toBe(false);

    const p4 = await caches.open("mzp-pages-v4");
    const s4 = await caches.open("mzp-static-v4");
    expect(await p4.match("/sermons/offline-safe")).toBeDefined();
    expect(await s4.match("/_next/static/chunks/local-only.js")).toBeDefined();
  });

  it("copies eligible legacy /_next/static/* assets when v4 /sermons hub is already complete and v3 pages only holds /sermons", async () => {
    const caches = createMemoryCacheStorage();
    const p4 = await caches.open("mzp-pages-v4");
    const s4 = await caches.open("mzp-static-v4");
    const p3 = await caches.open("mzp-pages-v3");
    const s3 = await caches.open("mzp-static-v3");

    await p4.put(
      "/sermons",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/hub-v4.js"></script><body>Complete v4 Hub</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await s4.put(
      "/_next/static/chunks/hub-v4.js",
      createBasicResponse("console.log('hub-v4');", {
        headers: { "content-type": "application/javascript" },
      })
    );

    // v3 only contains /sermons (early continue branch because v4 hub is already complete)
    await p3.put(
      "/sermons",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/hub-v3.js"></script><body>Legacy v3 Hub</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await s3.put(
      "/_next/static/chunks/shared-reader-chunk.js",
      createBasicResponse("console.log('shared-reader');", {
        headers: { "content-type": "application/javascript" },
      })
    );
    await s3.put(
      "/images/should-not-copy-non-static.png",
      createBasicResponse("png-bytes", {
        headers: { "content-type": "image/png" },
      })
    );

    const sw = loadServiceWorkerHarness({
      caches,
      async fetchImpl() {
        throw new Error("Offline");
      },
    });

    await sw.runLifecycle("activate");

    expect(await caches.has("mzp-pages-v3")).toBe(false);
    expect(await caches.has("mzp-static-v3")).toBe(false);

    const hub = await p4.match("/sermons");
    expect(await hub!.text()).toContain("Complete v4 Hub");
    expect(
      await s4.match("/_next/static/chunks/shared-reader-chunk.js")
    ).toBeDefined();
    expect(
      await s4.match("/images/should-not-copy-non-static.png")
    ).toBeUndefined();
  });

  it("retains v3 compatibility caches while open legacy clients remain, deletes unrelated caches, and cleans up after all clients announce v4", async () => {
    const caches = createMemoryCacheStorage();
    const p3 = await caches.open("mzp-pages-v3");
    const s3 = await caches.open("mzp-static-v3");
    const rsc3 = await caches.open("mzp-rsc-v3");
    await caches.open("unrelated-cache-v1");

    await p3.put(
      "/sermons/v3-reading",
      createBasicResponse(
        '<html><script src="/_next/static/chunks/v3-chunk.js"></script><body>V3 Reading</body></html>',
        { headers: { "content-type": "text/html; charset=utf-8" } }
      )
    );
    await s3.put(
      "/_next/static/chunks/v3-chunk.js",
      createBasicResponse("console.log('v3-chunk');", {
        headers: { "content-type": "application/javascript" },
      })
    );
    await rsc3.put(
      "https://rccgmzp.com/__rsc__/about",
      createBasicResponse("0:[\"rsc-v3\"]", {
        headers: { "content-type": "text/x-component" },
      })
    );

    const openClients = [{ id: "tab-v3-open" }, { id: "tab-reloaded" }];
    const sw = loadServiceWorkerHarness({
      caches,
      openClients,
      async fetchImpl() {
        throw new Error("Offline");
      },
    });

    await sw.runLifecycle("activate");

    // Unrelated cache deleted immediately; v3 compatibility caches retained while un-upgraded tabs exist
    expect(await caches.has("unrelated-cache-v1")).toBe(false);
    expect(await caches.has("mzp-pages-v3")).toBe(true);
    expect(await caches.has("mzp-static-v3")).toBe(true);
    expect(await caches.has("mzp-rsc-v3")).toBe(true);

    // One tab announces v4, second tab still un-upgraded -> compatibility caches stay retained
    await sw.dispatchMessage(
      { type: "CLIENT_VERSION_HELLO", cacheVersion: "v4" },
      "tab-reloaded"
    );
    expect(await caches.has("mzp-pages-v3")).toBe(true);
    expect(await caches.has("mzp-static-v3")).toBe(true);
    expect(await caches.has("mzp-rsc-v3")).toBe(true);

    // Second tab reloads and announces v4 -> retained compatibility caches clean up
    await sw.dispatchMessage(
      { type: "CLIENT_VERSION_HELLO", cacheVersion: "v4" },
      "tab-v3-open"
    );
    expect(await caches.has("mzp-pages-v3")).toBe(false);
    expect(await caches.has("mzp-static-v3")).toBe(false);
    expect(await caches.has("mzp-rsc-v3")).toBe(false);
  });

  it("returns retained legacy /_next/static/ chunks immediately and bounds static fetches before legacy fallback when network stalls", async () => {
    vi.useFakeTimers();
    try {
      const caches = createMemoryCacheStorage();
      const s3 = await caches.open("mzp-static-v3");

      await s3.put(
        "/_next/static/chunks/v3-legacy-only.js",
        createBasicResponse("console.log('v3-legacy-only');", {
          headers: { "content-type": "application/javascript" },
        })
      );
      await s3.put(
        "/images/v3-only-photo.webp",
        createBasicResponse("webp-legacy", {
          headers: { "content-type": "image/webp" },
        })
      );

      const fetchCalls: string[] = [];
      const sw = loadServiceWorkerHarness({
        caches,
        fetchImpl(input, init) {
          fetchCalls.push(normalizeUrl(input));
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              const err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            });
          });
        },
      });

      // Versioned /_next/static/ chunk retained in legacy cache returns immediately without waiting for network
      const chunkRes = await sw.dispatchFetch({
        url: "https://rccgmzp.com/_next/static/chunks/v3-legacy-only.js",
        method: "GET",
        mode: "no-cors",
      });
      expect(chunkRes?.status).toBe(200);
      expect(await chunkRes!.text()).toContain("v3-legacy-only");
      expect(fetchCalls).toEqual([]);

      // Uncached-in-v4 image hits bounded fetchWithTimeout and falls back cleanly to legacy cache on stall
      const imgPromise = sw.dispatchFetch({
        url: "https://rccgmzp.com/images/v3-only-photo.webp",
        method: "GET",
        mode: "no-cors",
      });
      await vi.advanceTimersByTimeAsync(5000);
      const imgRes = await imgPromise;
      expect(imgRes?.status).toBe(200);
      expect(await imgRes!.text()).toContain("webp-legacy");
      expect(fetchCalls).toEqual([
        "https://rccgmzp.com/images/v3-only-photo.webp",
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("subscribeToActivatedController", () => {
  function createMockEventTarget() {
    const map = new Map<string, Set<EventListener>>();
    return {
      addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
        const fn =
          typeof listener === "function" ? listener : listener.handleEvent;
        const set = map.get(type) ?? new Set();
        set.add(fn);
        map.set(type, set);
      },
      removeEventListener(
        type: string,
        listener: EventListenerOrEventListenerObject
      ) {
        const fn =
          typeof listener === "function" ? listener : listener.handleEvent;
        map.get(type)?.delete(fn);
      },
      dispatch(type: string) {
        for (const fn of map.get(type) ?? []) {
          fn(new Event(type));
        }
      },
      listenerCount(type: string) {
        return map.get(type)?.size ?? 0;
      },
    };
  }

  it("fires immediately when controller is already activated, and waits for statechange otherwise", () => {
    const swTarget = createMockEventTarget();
    const workerTarget = createMockEventTarget();

    const controller: MinimalServiceWorkerLike &
      ReturnType<typeof createMockEventTarget> = {
      state: "activating",
      ...workerTarget,
    };
    const container: MinimalServiceWorkerContainerLike &
      ReturnType<typeof createMockEventTarget> = {
      controller: null,
      ...swTarget,
    };

    const onActivated = vi.fn();
    const cleanup = subscribeToActivatedController(container, onActivated);

    // Activating controller -> must NOT fire until state === "activated"
    container.controller = controller;
    swTarget.dispatch("controllerchange");
    expect(onActivated).not.toHaveBeenCalled();
    expect(workerTarget.listenerCount("statechange")).toBe(1);

    // Intermediate state -> still does not fire
    controller.state = "activating";
    workerTarget.dispatch("statechange");
    expect(onActivated).not.toHaveBeenCalled();

    // Transitions to activated -> fires once & detaches listener
    controller.state = "activated";
    workerTarget.dispatch("statechange");
    expect(onActivated).toHaveBeenCalledTimes(1);
    expect(workerTarget.listenerCount("statechange")).toBe(0);

    // Subsequent controllerchange with already-activated worker -> fires immediately
    swTarget.dispatch("controllerchange");
    expect(onActivated).toHaveBeenCalledTimes(2);
    expect(workerTarget.listenerCount("statechange")).toBe(0);

    cleanup();
    expect(swTarget.listenerCount("controllerchange")).toBe(0);
  });

  it("tracks an already-activating controller on mount and invokes onActivated on its statechange without controllerchange", () => {
    const swTarget = createMockEventTarget();
    const workerTarget = createMockEventTarget();

    const controller: MinimalServiceWorkerLike &
      ReturnType<typeof createMockEventTarget> = {
      state: "activating",
      ...workerTarget,
    };
    const container: MinimalServiceWorkerContainerLike &
      ReturnType<typeof createMockEventTarget> = {
      controller,
      ...swTarget,
    };

    const onActivated = vi.fn();
    const cleanup = subscribeToActivatedController(container, onActivated);

    expect(onActivated).not.toHaveBeenCalled();
    expect(workerTarget.listenerCount("statechange")).toBe(1);

    controller.state = "activated";
    workerTarget.dispatch("statechange");

    expect(onActivated).toHaveBeenCalledTimes(1);
    expect(workerTarget.listenerCount("statechange")).toBe(0);

    cleanup();
    expect(swTarget.listenerCount("controllerchange")).toBe(0);
  });
});

describe("createVerificationCoordinator", () => {
  it("prevents slower earlier verification resolve or reject from overwriting newer activation results, and honors cancel()", async () => {
    const deferreds: Array<{
      resolve: (val: string[]) => void;
      reject: (err: unknown) => void;
    }> = [];
    const runVerification = vi.fn(
      () =>
        new Promise<string[]>((resolve, reject) => {
          deferreds.push({ resolve, reject });
        })
    );
    const onResult = vi.fn();
    const onError = vi.fn();

    const coordinator = createVerificationCoordinator(
      runVerification,
      onResult,
      onError
    );

    // Trigger #1 (slow), then trigger #2 (faster newer activation)
    const p1 = coordinator.trigger();
    const p2 = coordinator.trigger();
    expect(deferreds).toHaveLength(2);

    deferreds[1]!.resolve(["fresh-v4-sermon"]);
    await p2;
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenLastCalledWith(["fresh-v4-sermon"]);

    // Late resolve of trigger #1 MUST be ignored
    deferreds[0]!.resolve(["stale-v3-empty"]);
    await p1;
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();

    // Trigger #3 (slow reject), then trigger #4 (fast success)
    const p3 = coordinator.trigger();
    const p4 = coordinator.trigger();
    deferreds[3]!.resolve(["newest-sermon"]);
    await p4;
    expect(onResult).toHaveBeenCalledTimes(2);
    expect(onResult).toHaveBeenLastCalledWith(["newest-sermon"]);

    // Late reject of trigger #3 MUST NOT wipe newer state
    deferreds[2]!.reject(new Error("stale cache read error"));
    await p3;
    expect(onError).not.toHaveBeenCalled();
    expect(onResult).toHaveBeenCalledTimes(2);

    // Pending trigger #5 suppressed once cancel() runs
    const p5 = coordinator.trigger();
    coordinator.cancel();
    deferreds[4]!.resolve(["post-unmount"]);
    await p5;
    expect(onResult).toHaveBeenCalledTimes(2);
    expect(onError).not.toHaveBeenCalled();
  });
});

describe("Sprint 3C SW /saved route warming & /api/reactions/amen exclusion", () => {
  it("warms /saved into mzp-pages-v4 and never intercepts POST /api/reactions/amen", async () => {
    const caches = createMemoryCacheStorage();
    const sw = loadServiceWorkerHarness({
      caches,
      async fetchImpl(input) {
        const url = new URL(normalizeUrl(input));
        if (
          url.pathname.startsWith("/_next/static/") ||
          url.pathname.startsWith("/icons/") ||
          url.pathname.startsWith("/images/") ||
          url.pathname === "/manifest.webmanifest"
        ) {
          return createBasicResponse("/* asset */", {
            headers: { "content-type": "application/javascript" },
          });
        }
        return createBasicResponse(`<html><body>Route: ${url.pathname}</body></html>`, {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      },
    });

    await sw.runLifecycle("install");
    await sw.runLifecycle("activate");

    const p4 = await caches.open("mzp-pages-v4");
    const savedHit = await p4.match("/saved");
    expect(savedHit).toBeDefined();
    expect(await savedHit!.text()).toContain("Route: /saved");

    // POST /api/reactions/amen MUST NOT be intercepted
    const postReaction = await sw.dispatchFetch({
      url: "https://rccgmzp.com/api/reactions/amen",
      method: "POST",
      mode: "cors",
    });
    expect(postReaction).toBeUndefined();

    // Even a GET to /api/reactions/amen MUST be excluded by isExcludedPath()
    const getReaction = await sw.dispatchFetch({
      url: "https://rccgmzp.com/api/reactions/amen",
      method: "GET",
      mode: "cors",
    });
    expect(getReaction).toBeUndefined();
  });
});
