const CACHE_VERSION = "v4";
const STATIC_CACHE = `mzp-static-${CACHE_VERSION}`;
const IMAGES_CACHE = `mzp-images-${CACHE_VERSION}`;
const PAGES_CACHE = `mzp-pages-${CACHE_VERSION}`;
const RSC_CACHE = `mzp-rsc-${CACHE_VERSION}`;
const LEGACY_HUB_SOURCE_HEADER = "x-mzp-legacy-source-cache";

const ALLOWED_CACHES = new Set([
  STATIC_CACHE,
  IMAGES_CACHE,
  PAGES_CACHE,
  RSC_CACHE,
]);

const LEGACY_COMPAT_CACHE_PREFIXES = [
  "mzp-pages-",
  "mzp-static-",
  "mzp-rsc-",
  "mzp-images-",
];

function isLegacyCompatCache(name) {
  return (
    !ALLOWED_CACHES.has(name) &&
    LEGACY_COMPAT_CACHE_PREFIXES.some((prefix) => name.startsWith(prefix))
  );
}

let migrationRanInThisWorker = false;
let migrationPreserveCacheNames = new Set();
const currentVersionClientIds = new Set();
const requestedClientVersionIds = new Set();

const MAX_IMAGES_ENTRIES = 25;
const MAX_RSC_ENTRIES = 40;
const MAX_PAGES_ENTRIES = 35;

const PROTECTED_PAGE_KEYS = new Set([
  "/offline",
  "/hymns",
  "/",
  "/about",
  "/departments",
  "/give",
  "/contact",
  "/prayer-request",
  "/welcome",
  "/sermons",
  "/saved",
]);

const PRECACHE_PAGES = ["/offline", "/hymns"];
const CORE_WARM_ROUTES = [
  "/",
  "/about",
  "/departments",
  "/give",
  "/sermons",
  "/hymns",
  "/contact",
  "/prayer-request",
  "/welcome",
  "/saved",
];
const PRECACHE_STATIC = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon-maskable-192.png",
  "/images/rccg-site-icon.png",
  "/images/mount-zion-mark.svg",
  "/images/bank-ecobank.webp",
  "/images/bank-jubilee-life.webp",
];

const CACHEABLE_PUBLIC_ROUTES = new Set([
  "/",
  "/about",
  "/departments",
  "/give",
  "/hymns",
  "/contact",
  "/prayer-request",
  "/welcome",
  "/sermons",
  "/saved",
  "/events",
  "/testimonies",
  "/offline",
]);

function isExcludedPath(pathname) {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/project" ||
    pathname.startsWith("/project/") ||
    pathname === "/push" ||
    pathname.startsWith("/push/")
  );
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/images/") ||
    pathname === "/manifest.webmanifest"
  );
}

function isImageOptimizer(pathname) {
  return pathname === "/_next/image";
}

function isRscRequest(request, url) {
  return (
    request.mode !== "navigate" &&
    (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc"))
  );
}

function isCacheablePublicRoute(pathname) {
  return (
    CACHEABLE_PUBLIC_ROUTES.has(pathname) ||
    pathname.startsWith("/hymns/") ||
    pathname.startsWith("/sermons/")
  );
}

function buildCanonicalPageKey(url) {
  if (
    url.pathname === "/sermons" &&
    url.searchParams.has("segment") &&
    !url.searchParams.has("q") &&
    !url.searchParams.has("page")
  ) {
    const seg = url.searchParams.get("segment") || "";
    if (seg.length > 0) {
      return `/sermons?segment=${encodeURIComponent(seg)}`;
    }
  }
  return url.pathname;
}

async function prunePagesCache(cache, maxEntries) {
  const keys = await cache.keys();
  const evictable = keys.filter((req) => {
    try {
      const reqUrl = new URL(req.url);
      const keyPath = `${reqUrl.pathname}${reqUrl.search}`;
      return !PROTECTED_PAGE_KEYS.has(keyPath);
    } catch {
      return true;
    }
  });

  let total = keys.length;
  while (total > maxEntries && evictable.length > 0) {
    const oldest = evictable.shift();
    if (oldest) {
      await cache.delete(oldest);
      total -= 1;
    }
  }
}

function buildCanonicalRscKey(url) {
  const params = new URLSearchParams(url.search);
  params.delete("_rsc");
  params.sort();
  const qs = params.toString();
  return `${url.origin}/__rsc__${url.pathname}${qs ? `?${qs}` : ""}`;
}

async function pruneCache(cache, maxEntries) {
  const keys = await cache.keys();
  while (keys.length > maxEntries) {
    const oldest = keys.shift();
    if (oldest) {
      await cache.delete(oldest);
    }
  }
}

function extractNextStaticAssetUrls(htmlText) {
  const urls = new Set();
  const normalized = htmlText.replace(/\\+\//g, "/");
  const pattern = /\/_next\/static\/(?:chunks|css)\/[^\s"'<>\\,;]+?\.(?:js|css)(?:\?[^\s"'<>\\,;]+)?/g;
  let match = pattern.exec(normalized);
  while (match !== null) {
    const candidate = match[0];
    if (
      !candidate.endsWith(".map") &&
      !candidate.includes("/(admin)") &&
      !candidate.includes("/admin/")
    ) {
      urls.add(candidate);
    }
    match = pattern.exec(normalized);
  }
  return Array.from(urls);
}

async function cacheStaticAssets(staticCache, assetUrls) {
  const chunkList = Array.from(new Set(assetUrls));
  let failedCount = 0;

  for (let i = 0; i < chunkList.length; i += 3) {
    const batch = chunkList.slice(i, i + 3);
    const results = await Promise.allSettled(
      batch.map(async (assetUrl) => {
        const alreadyCached = await staticCache.match(assetUrl);
        if (alreadyCached) return true;

        const response = await fetchWithTimeout(new Request(assetUrl), 10000);
        if (response && response.ok && response.type === "basic") {
          await staticCache.put(assetUrl, response.clone());
          return true;
        }
        return false;
      })
    );

    for (const res of results) {
      if (res.status === "rejected" || res.value !== true) {
        failedCount += 1;
      }
    }
  }

  return { failedCount };
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const [staticCache, pagesCache] = await Promise.all([
        caches.open(STATIC_CACHE),
        caches.open(PAGES_CACHE),
      ]);

      const discoveredChunks = new Set();

      await Promise.allSettled([
        ...PRECACHE_PAGES.map(async (url) => {
          const response = await fetch(url, { cache: "reload" });
          if (
            response &&
            response.ok &&
            response.type === "basic" &&
            (response.headers.get("content-type") || "")
              .toLowerCase()
              .includes("text/html")
          ) {
            await pagesCache.put(url, response.clone());
            const htmlText = await response.text();
            for (const assetUrl of extractNextStaticAssetUrls(htmlText)) {
              discoveredChunks.add(assetUrl);
            }
          }
        }),
        ...PRECACHE_STATIC.map(async (url) => {
          const response = await fetch(url, { cache: "reload" });
          if (response && response.ok && response.type === "basic") {
            await staticCache.put(url, response.clone());
          }
        }),
      ]);

      if (discoveredChunks.size > 0) {
        await cacheStaticAssets(staticCache, Array.from(discoveredChunks));
      }

      try {
        await warmCoreRoutesAndChunks(CORE_WARM_ROUTES);
      } catch {
        // Best-effort core route warming during install; activate retries before legacy cleanup.
      }

      await self.skipWaiting();
    })()
  );
});

async function areHtmlAssetsCached(response, staticCache) {
  try {
    const htmlText = await response.clone().text();
    const assetUrls = extractNextStaticAssetUrls(htmlText);
    if (assetUrls.length === 0) {
      return true;
    }
    const matches = await Promise.all(
      assetUrls.map((assetUrl) => staticCache.match(assetUrl))
    );
    return matches.every(Boolean);
  } catch {
    return false;
  }
}

function isRestoredLegacyHubResponse(response) {
  return Boolean(
    response &&
      response.headers &&
      response.headers.get(LEGACY_HUB_SOURCE_HEADER)
  );
}

async function createTaggedLegacyHubResponse(response, sourceCacheName) {
  const headers = new Headers(response.headers);
  headers.set(LEGACY_HUB_SOURCE_HEADER, sourceCacheName);
  const body = await response.clone().arrayBuffer();
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function getRestoredLegacyHubPreserveCaches(cacheNames) {
  const preserve = new Set();
  try {
    const pagesCache = await caches.open(PAGES_CACHE);
    const hub = await pagesCache.match("/sermons");
    const sourceCacheName =
      hub && hub.headers ? hub.headers.get(LEGACY_HUB_SOURCE_HEADER) : null;
    if (!sourceCacheName) {
      return preserve;
    }

    if (cacheNames.includes(sourceCacheName)) {
      preserve.add(sourceCacheName);
    }

    const versionSuffix = sourceCacheName.startsWith("mzp-pages-")
      ? sourceCacheName.slice("mzp-pages-".length)
      : "";
    if (versionSuffix) {
      for (const prefix of LEGACY_COMPAT_CACHE_PREFIXES) {
        const pairedName = `${prefix}${versionSuffix}`;
        if (!ALLOWED_CACHES.has(pairedName) && cacheNames.includes(pairedName)) {
          preserve.add(pairedName);
        }
      }
    } else {
      for (const name of cacheNames) {
        if (name.startsWith("mzp-static-") && name !== STATIC_CACHE) {
          preserve.add(name);
        }
      }
    }
  } catch {
    for (const name of cacheNames) {
      if (isLegacyCompatCache(name)) {
        preserve.add(name);
      }
    }
  }
  return preserve;
}

async function migrateLegacySermonCachesToCurrent(cacheNames) {
  const preserveCacheNames = new Set();
  const legacyPageCacheNames = cacheNames.filter(
    (name) => name.startsWith("mzp-pages-") && name !== PAGES_CACHE
  );
  const legacyStaticCacheNames = cacheNames.filter(
    (name) => name.startsWith("mzp-static-") && name !== STATIC_CACHE
  );

  if (legacyPageCacheNames.length === 0 && legacyStaticCacheNames.length === 0) {
    return preserveCacheNames;
  }

  let pagesCache;
  let staticCache;
  let legacyPageEntries = [];
  let legacyStaticCaches = [];

  try {
    const [pCache, sCache, oldPages, oldStatics] = await Promise.all([
      caches.open(PAGES_CACHE),
      caches.open(STATIC_CACHE),
      Promise.all(
        legacyPageCacheNames.map(async (name) => ({
          name,
          cache: await caches.open(name),
        }))
      ),
      Promise.all(legacyStaticCacheNames.map((name) => caches.open(name))),
    ]);
    pagesCache = pCache;
    staticCache = sCache;
    legacyPageEntries = oldPages;
    legacyStaticCaches = oldStatics;
  } catch {
    for (const name of legacyPageCacheNames) {
      preserveCacheNames.add(name);
    }
    for (const name of legacyStaticCacheNames) {
      preserveCacheNames.add(name);
    }
    return preserveCacheNames;
  }

  let migratedPages = 0;
  const pageCacheOutcomes = [];

  for (const { name: oldPagesCacheName, cache: oldPagesCache } of legacyPageEntries) {
    let pageCacheFullyMigrated = true;
    const failedDirectAssets = new Set();
    let requests = [];

    try {
      requests = await oldPagesCache.keys();
    } catch {
      pageCacheFullyMigrated = false;
    }

    for (const req of requests) {
      let reqUrl;
      try {
        reqUrl = new URL(req.url);
      } catch {
        continue;
      }
      if (reqUrl.origin !== self.location.origin) {
        continue;
      }

      const isSermonDetail =
        reqUrl.pathname.startsWith("/sermons/") &&
        reqUrl.pathname.length > "/sermons/".length;
      const isSermonSegment =
        reqUrl.pathname === "/sermons" &&
        reqUrl.searchParams.has("segment") &&
        !reqUrl.searchParams.has("q") &&
        !reqUrl.searchParams.has("page");
      const isSermonHub =
        reqUrl.pathname === "/sermons" &&
        !reqUrl.searchParams.has("segment") &&
        !reqUrl.searchParams.has("q") &&
        !reqUrl.searchParams.has("page");

      if (!isSermonDetail && !isSermonSegment && !isSermonHub) {
        continue;
      }

      try {
        const canonicalKey = buildCanonicalPageKey(reqUrl);
        const alreadyInCurrent = await pagesCache.match(canonicalKey);

        // Keep fresh v4 /sermons hub only when its required assets are cached;
        // otherwise restore the legacy hub and its static dependencies before deleting source caches.
        let restoreIncompleteHub = false;
        if (isSermonHub && alreadyInCurrent) {
          if (isRestoredLegacyHubResponse(alreadyInCurrent)) {
            continue;
          }
          const freshHubComplete = await areHtmlAssetsCached(
            alreadyInCurrent,
            staticCache
          );
          if (freshHubComplete) {
            continue;
          }
          restoreIncompleteHub = true;
        }

        const oldResponse = await oldPagesCache.match(req);
        if (!oldResponse) {
          if (restoreIncompleteHub) {
            pageCacheFullyMigrated = false;
          }
          continue;
        }

        let htmlText = null;
        try {
          htmlText = await oldResponse.clone().text();
        } catch {
          htmlText = null;
        }

        if (!alreadyInCurrent || restoreIncompleteHub) {
          const responseToStore = isSermonHub
            ? await createTaggedLegacyHubResponse(oldResponse, oldPagesCacheName)
            : oldResponse;
          await pagesCache.put(canonicalKey, responseToStore);
          migratedPages += 1;
        }

        if (htmlText) {
          const assetUrls = extractNextStaticAssetUrls(htmlText);
          for (const assetUrl of assetUrls) {
            if (await staticCache.match(assetUrl)) {
              continue;
            }
            for (const oldStaticCache of legacyStaticCaches) {
              const legacyAsset = await oldStaticCache.match(assetUrl);
              if (legacyAsset) {
                try {
                  await staticCache.put(assetUrl, legacyAsset);
                } catch {
                  failedDirectAssets.add(assetUrl);
                }
                break;
              }
            }
          }
        }
      } catch {
        pageCacheFullyMigrated = false;
      }
    }

    pageCacheOutcomes.push({
      oldPagesCacheName,
      pageCacheFullyMigrated,
      failedDirectAssets,
    });
  }

  // Copy remaining same-origin /_next/static/* assets (including indirect dynamic chunks & fonts)
  // independently of whether any legacy page cache or sermon-page entries exist.
  let indirectStaticPending = false;
  if (legacyStaticCaches.length > 0) {
    for (const oldStaticCache of legacyStaticCaches) {
      let assetRequests = [];
      try {
        assetRequests = await oldStaticCache.keys();
      } catch {
        indirectStaticPending = true;
        continue;
      }

      for (const assetReq of assetRequests) {
        let assetUrlObj;
        try {
          assetUrlObj = new URL(assetReq.url);
        } catch {
          continue;
        }
        if (
          assetUrlObj.origin !== self.location.origin ||
          !assetUrlObj.pathname.startsWith("/_next/static/")
        ) {
          continue;
        }

        try {
          if (await staticCache.match(assetReq)) {
            continue;
          }
          const legacyAsset = await oldStaticCache.match(assetReq);
          if (legacyAsset) {
            await staticCache.put(assetReq, legacyAsset);
          }
        } catch {
          indirectStaticPending = true;
        }
      }
    }
  }

  for (const outcome of pageCacheOutcomes) {
    let missingDirectAsset = false;
    for (const assetUrl of outcome.failedDirectAssets) {
      try {
        if (!(await staticCache.match(assetUrl))) {
          missingDirectAsset = true;
          break;
        }
      } catch {
        missingDirectAsset = true;
        break;
      }
    }

    if (!outcome.pageCacheFullyMigrated || missingDirectAsset) {
      preserveCacheNames.add(outcome.oldPagesCacheName);
      for (const staticName of legacyStaticCacheNames) {
        preserveCacheNames.add(staticName);
      }
    }
  }

  if (indirectStaticPending) {
    for (const name of legacyPageCacheNames) {
      preserveCacheNames.add(name);
    }
    for (const staticName of legacyStaticCacheNames) {
      preserveCacheNames.add(staticName);
    }
  }

  if (migratedPages > 0) {
    try {
      await prunePagesCache(pagesCache, MAX_PAGES_ENTRIES);
    } catch {
      // Never block activation on cache pruning errors.
    }
  }

  return preserveCacheNames;
}

async function getOpenWindowClients() {
  if (!self.clients || typeof self.clients.matchAll !== "function") {
    return [];
  }
  try {
    return await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
  } catch {
    return [];
  }
}

function pruneTrackedClients(openWindowClients) {
  const openIds = new Set(openWindowClients.map((client) => client.id));
  for (const trackedId of Array.from(currentVersionClientIds)) {
    if (!openIds.has(trackedId)) {
      currentVersionClientIds.delete(trackedId);
    }
  }
  for (const trackedId of Array.from(requestedClientVersionIds)) {
    if (!openIds.has(trackedId)) {
      requestedClientVersionIds.delete(trackedId);
    }
  }
}

function requestClientVersionAcknowledgements(openWindowClients) {
  for (const client of openWindowClients) {
    if (
      !client ||
      currentVersionClientIds.has(client.id) ||
      requestedClientVersionIds.has(client.id) ||
      typeof client.postMessage !== "function"
    ) {
      continue;
    }
    requestedClientVersionIds.add(client.id);
    try {
      client.postMessage({
        type: "REQUEST_CLIENT_VERSION",
        cacheVersion: CACHE_VERSION,
      });
    } catch {
      // Ignore postMessage failure for closing clients.
    }
  }
}

async function cleanupRetainedLegacyCachesIfSafe() {
  const cacheNames = await caches.keys();
  const retainedCompatCaches = cacheNames.filter((name) =>
    isLegacyCompatCache(name)
  );
  if (retainedCompatCaches.length === 0) {
    return;
  }

  if (!migrationRanInThisWorker || migrationPreserveCacheNames.size > 0) {
    try {
      migrationPreserveCacheNames =
        await migrateLegacySermonCachesToCurrent(cacheNames);
      migrationRanInThisWorker = true;
    } catch {
      return;
    }
  }

  const openWindowClients = await getOpenWindowClients();
  pruneTrackedClients(openWindowClients);

  const hasUnupgradedOpenClients = openWindowClients.some(
    (client) => !currentVersionClientIds.has(client.id)
  );
  if (hasUnupgradedOpenClients) {
    requestClientVersionAcknowledgements(openWindowClients);
    return;
  }

  const restoredHubPreserveCaches =
    await getRestoredLegacyHubPreserveCaches(cacheNames);

  await Promise.all(
    retainedCompatCaches
      .filter(
        (name) =>
          !migrationPreserveCacheNames.has(name) &&
          !restoredHubPreserveCaches.has(name)
      )
      .map((name) => caches.delete(name))
  );
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      migrationRanInThisWorker = false;
      const cacheNames = await caches.keys();
      let preserveCacheNames = new Set();
      try {
        preserveCacheNames = await migrateLegacySermonCachesToCurrent(cacheNames);
        migrationPreserveCacheNames = preserveCacheNames;
        migrationRanInThisWorker = true;
      } catch {
        for (const name of cacheNames) {
          if (
            (name.startsWith("mzp-pages-") && name !== PAGES_CACHE) ||
            (name.startsWith("mzp-static-") && name !== STATIC_CACHE)
          ) {
            preserveCacheNames.add(name);
          }
        }
        migrationPreserveCacheNames = preserveCacheNames;
      }

      const restoredHubPreserveCaches =
        await getRestoredLegacyHubPreserveCaches(cacheNames);

      const openWindowClients = await getOpenWindowClients();
      if (openWindowClients.length > 0) {
        pruneTrackedClients(openWindowClients);
      }
      const hasUnupgradedOpenClients = openWindowClients.some(
        (client) => !currentVersionClientIds.has(client.id)
      );

      await Promise.all(
        cacheNames
          .filter((name) => {
            if (
              ALLOWED_CACHES.has(name) ||
              preserveCacheNames.has(name) ||
              restoredHubPreserveCaches.has(name)
            ) {
              return false;
            }
            if (hasUnupgradedOpenClients && isLegacyCompatCache(name)) {
              return false;
            }
            return true;
          })
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
      if (
        hasUnupgradedOpenClients &&
        cacheNames.some((name) => isLegacyCompatCache(name))
      ) {
        requestClientVersionAcknowledgements(openWindowClients);
      }
    })()
  );
});

async function warmCoreRoutesAndChunks(routes) {
  const safeRoutes = (Array.isArray(routes) ? routes : []).filter(
    (r) => typeof r === "string" && r.startsWith("/") && !isExcludedPath(r)
  );
  if (safeRoutes.length === 0) {
    return { ok: true, warmedRoutes: 0, failedRoutes: 0, failedChunks: 0 };
  }

  const [pagesCache, staticCache] = await Promise.all([
    caches.open(PAGES_CACHE),
    caches.open(STATIC_CACHE),
  ]);

  const discoveredChunks = new Set();
  let failedRoutes = 0;

  // Warm core public HTML routes in small batches of 2
  for (let i = 0; i < safeRoutes.length; i += 2) {
    const batch = safeRoutes.slice(i, i + 2);
    const batchResults = await Promise.allSettled(
      batch.map(async (route) => {
        let htmlText = null;
        const existing = await pagesCache.match(route);
        const isRestoredLegacyHub =
          route === "/sermons" && isRestoredLegacyHubResponse(existing);
        if (existing && !isRestoredLegacyHub) {
          htmlText = await existing.text();
        } else {
          const response = await fetchWithTimeout(
            new Request(route, {
              headers: { Accept: "text/html" },
            }),
            10000
          );
          const contentType = (
            response.headers.get("content-type") || ""
          ).toLowerCase();
          if (
            response &&
            response.ok &&
            response.type === "basic" &&
            contentType.includes("text/html")
          ) {
            if (isRestoredLegacyHub) {
              const freshHtml = await response.clone().text();
              const freshAssets = extractNextStaticAssetUrls(freshHtml);
              if (freshAssets.length > 0) {
                const { failedCount } = await cacheStaticAssets(
                  staticCache,
                  freshAssets
                );
                if (failedCount > 0) {
                  return false;
                }
              }
              await pagesCache.put(route, response);
              htmlText = freshHtml;
            } else {
              await pagesCache.put(route, response.clone());
              htmlText = await response.text();
            }
          } else {
            return false;
          }
        }

        if (htmlText) {
          for (const assetUrl of extractNextStaticAssetUrls(htmlText)) {
            discoveredChunks.add(assetUrl);
          }
        }
        return Boolean(htmlText);
      })
    );

    for (const res of batchResults) {
      if (res.status === "rejected" || res.value !== true) {
        failedRoutes += 1;
      }
    }
  }

  // Cache missing /_next/static/(chunks|css)/* bundles discovered in core routes
  const { failedCount: failedChunks } = await cacheStaticAssets(
    staticCache,
    Array.from(discoveredChunks)
  );

  return {
    ok: failedRoutes === 0 && failedChunks === 0,
    warmedRoutes: Math.max(0, safeRoutes.length - failedRoutes),
    failedRoutes,
    failedChunks,
  };
}

self.addEventListener("message", (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== "object") return;

  if (payload.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (payload.type === "WARM_PAGE") {
    const replyPort = event.ports && event.ports[0] ? event.ports[0] : null;
    const sourceClient = event.source;
    const rawPath = typeof payload.path === "string" ? payload.path : "";
    event.waitUntil(
      (async () => {
        let ok = false;
        try {
          if (rawPath.startsWith("/")) {
            const targetUrl = new URL(rawPath, self.location.origin);
            if (targetUrl.origin === self.location.origin) {
              ok = await warmHtmlDocumentInPagesCache(targetUrl, {
                skipIfCached: true,
              });
            }
          }
        } finally {
          const message = { type: "WARM_PAGE_DONE", ok, path: rawPath };
          if (replyPort) {
            replyPort.postMessage(message);
          } else if (sourceClient && "postMessage" in sourceClient) {
            sourceClient.postMessage(message);
          }
        }
      })()
    );
    return;
  }

  if (payload.type === "CLIENT_VERSION_HELLO") {
    const sourceClient = event.source;
    if (
      payload.cacheVersion === CACHE_VERSION &&
      sourceClient &&
      typeof sourceClient.id === "string"
    ) {
      currentVersionClientIds.add(sourceClient.id);
      requestedClientVersionIds.delete(sourceClient.id);
      event.waitUntil(cleanupRetainedLegacyCachesIfSafe());
    }
    return;
  }

  if (payload.type === "WARM_CORE_ASSETS") {
    const replyPort = event.ports && event.ports[0] ? event.ports[0] : null;
    const sourceClient = event.source;
    event.waitUntil(
      (async () => {
        if (
          payload.clientVersion === CACHE_VERSION &&
          sourceClient &&
          typeof sourceClient.id === "string"
        ) {
          currentVersionClientIds.add(sourceClient.id);
          requestedClientVersionIds.delete(sourceClient.id);
        }

        let warmResult = {
          ok: false,
          warmedRoutes: 0,
          failedRoutes: Array.isArray(payload.routes) ? payload.routes.length : 0,
          failedChunks: 0,
        };
        try {
          warmResult = await warmCoreRoutesAndChunks(payload.routes);
        } finally {
          try {
            await cleanupRetainedLegacyCachesIfSafe();
          } catch {
            // Never block warm completion reply on cleanup.
          }
          const message = {
            type: "WARM_CORE_ASSETS_DONE",
            cacheVersion: CACHE_VERSION,
            ...warmResult,
          };
          if (replyPort) {
            replyPort.postMessage(message);
          } else if (sourceClient && "postMessage" in sourceClient) {
            sourceClient.postMessage(message);
          }
        }
      })()
    );
  }
});

async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function matchInLegacyCaches(prefix, excludeName, lookupKeys) {
  try {
    const names = await caches.keys();
    const legacyNames = names.filter(
      (name) => name.startsWith(prefix) && name !== excludeName
    );
    for (const cacheName of legacyNames) {
      const cache = await caches.open(cacheName);
      for (const key of lookupKeys) {
        if (!key) continue;
        const hit = await cache.match(key);
        if (hit) return hit;
      }
    }
  } catch {
    // Ignore legacy cache scan errors.
  }
  return undefined;
}

async function handleStaticAsset(request, url) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  const pathname = url ? url.pathname : new URL(request.url).pathname;
  if (pathname.startsWith("/_next/static/")) {
    const legacyChunk = await matchInLegacyCaches("mzp-static-", STATIC_CACHE, [
      request,
    ]);
    if (legacyChunk) {
      return legacyChunk;
    }
  }

  try {
    const response = await fetchWithTimeout(request, 5000);
    if (response && response.ok && response.type === "basic") {
      await cache.put(request, response.clone());
      return response;
    }
    const legacyHit = await matchInLegacyCaches("mzp-static-", STATIC_CACHE, [
      request,
    ]);
    return legacyHit || response;
  } catch (err) {
    const legacyHit = await matchInLegacyCaches("mzp-static-", STATIC_CACHE, [
      request,
    ]);
    if (legacyHit) return legacyHit;
    throw err;
  }
}

async function handleImageOptimizer(event, request, url) {
  const [imagesCache, staticCache] = await Promise.all([
    caches.open(IMAGES_CACHE),
    caches.open(STATIC_CACHE),
  ]);

  const cached = await imagesCache.match(request);
  if (cached) {
    event.waitUntil(
      (async () => {
        try {
          const fresh = await fetchWithTimeout(request, 4000);
          if (fresh && fresh.ok && fresh.type === "basic") {
            await imagesCache.put(request, fresh.clone());
            await pruneCache(imagesCache, MAX_IMAGES_ENTRIES);
          }
        } catch {
          // Ignore background SWR failure offline.
        }
      })()
    );
    return cached;
  }

  try {
    const response = await fetchWithTimeout(request, 4500);
    if (response && response.ok && response.type === "basic") {
      await imagesCache.put(request, response.clone());
      await pruneCache(imagesCache, MAX_IMAGES_ENTRIES);
    }
    return response;
  } catch {
    const targetSrc = url.searchParams.get("url");
    if (targetSrc) {
      const keys = await imagesCache.keys();
      for (const key of keys) {
        try {
          const keyUrl = new URL(key.url);
          if (keyUrl.searchParams.get("url") === targetSrc) {
            const widthTolerantMatch = await imagesCache.match(key);
            if (widthTolerantMatch) return widthTolerantMatch;
          }
        } catch {
          // Skip malformed cache key.
        }
      }

      if (targetSrc.startsWith("/images/")) {
        const rawMatch = await staticCache.match(targetSrc);
        if (rawMatch) return rawMatch;
      }
    }

    return Response.error();
  }
}

const inFlightPageWarms = new Map();

async function warmHtmlDocumentInPagesCache(url, options = {}) {
  const isSermonDetail =
    url.pathname.startsWith("/sermons/") &&
    url.pathname.length > "/sermons/".length;
  const isSermonSegment =
    url.pathname === "/sermons" &&
    url.searchParams.has("segment") &&
    !url.searchParams.has("q") &&
    !url.searchParams.has("page");

  if (!isSermonDetail && !isSermonSegment) {
    return false;
  }

  const canonicalKey = buildCanonicalPageKey(url);
  const existingPromise = inFlightPageWarms.get(canonicalKey);
  if (existingPromise) {
    return existingPromise;
  }

  const warmPromise = (async () => {
    try {
      const [pagesCache, staticCache] = await Promise.all([
        caches.open(PAGES_CACHE),
        caches.open(STATIC_CACHE),
      ]);

      if (options.skipIfCached) {
        const existing = await pagesCache.match(canonicalKey);
        if (existing) {
          const existingHtml = await existing.clone().text();
          const assetUrls = extractNextStaticAssetUrls(existingHtml);
          if (assetUrls.length === 0) {
            return true;
          }
          const { failedCount } = await cacheStaticAssets(
            staticCache,
            assetUrls
          );
          return failedCount === 0;
        }
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      let htmlText = null;
      try {
        const response = await fetch(
          new Request(canonicalKey, {
            headers: { Accept: "text/html" },
          }),
          { signal: controller.signal }
        );
        const contentType = (
          response.headers.get("content-type") || ""
        ).toLowerCase();
        if (
          response &&
          response.ok &&
          response.type === "basic" &&
          contentType.includes("text/html")
        ) {
          htmlText = await response.clone().text();
          await pagesCache.put(canonicalKey, response);
        }
      } finally {
        clearTimeout(timer);
      }

      if (htmlText !== null) {
        await prunePagesCache(pagesCache, MAX_PAGES_ENTRIES);
        const assetUrls = extractNextStaticAssetUrls(htmlText);
        if (assetUrls.length > 0) {
          const { failedCount } = await cacheStaticAssets(
            staticCache,
            assetUrls
          );
          return failedCount === 0;
        }
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      inFlightPageWarms.delete(canonicalKey);
    }
  })();

  inFlightPageWarms.set(canonicalKey, warmPromise);
  return warmPromise;
}

async function handleRscFetch(event, request, url) {
  const rscCache = await caches.open(RSC_CACHE);
  const canonicalKey = buildCanonicalRscKey(url);
  const isPrefetch = request.headers.get("Next-Router-Prefetch") === "1";

  try {
    const response = await fetchWithTimeout(request, 3000);
    const contentType = (
      response.headers.get("content-type") || ""
    ).toLowerCase();

    if (
      !isPrefetch &&
      response &&
      response.ok &&
      response.type === "basic" &&
      contentType.includes("text/x-component") &&
      isCacheablePublicRoute(url.pathname)
    ) {
      await rscCache.put(canonicalKey, response.clone());
      await pruneCache(rscCache, MAX_RSC_ENTRIES);
      event.waitUntil(warmHtmlDocumentInPagesCache(url));
    }
    return response;
  } catch {
    if (!isPrefetch) {
      const cachedRsc = await rscCache.match(canonicalKey);
      if (cachedRsc) {
        return cachedRsc;
      }
    }
    // Returning network error triggers Next.js App Router hard navigation fallback -> handleNavigation
    return Response.error();
  }
}

async function handleNavigation(event, request, url) {
  const pagesCache = await caches.open(PAGES_CACHE);
  const canonicalKey = buildCanonicalPageKey(url);
  const isSearchOrPaginated =
    url.searchParams.has("q") || url.searchParams.has("page");

  try {
    const response = await fetchWithTimeout(request, 3500);
    const contentType = (
      response.headers.get("content-type") || ""
    ).toLowerCase();
    if (
      !isSearchOrPaginated &&
      response &&
      response.ok &&
      response.type === "basic" &&
      contentType.includes("text/html") &&
      isCacheablePublicRoute(url.pathname)
    ) {
      const existingCached = await pagesCache.match(canonicalKey);
      if (
        canonicalKey === "/sermons" &&
        isRestoredLegacyHubResponse(existingCached)
      ) {
        const htmlCopy = response.clone();
        event.waitUntil(
          (async () => {
            try {
              const staticCache = await caches.open(STATIC_CACHE);
              const freshHtml = await htmlCopy.clone().text();
              const freshAssets = extractNextStaticAssetUrls(freshHtml);
              if (freshAssets.length > 0) {
                const { failedCount } = await cacheStaticAssets(
                  staticCache,
                  freshAssets
                );
                if (failedCount > 0) {
                  return;
                }
              }
              await pagesCache.put(canonicalKey, htmlCopy);
              await prunePagesCache(pagesCache, MAX_PAGES_ENTRIES);
              await cleanupRetainedLegacyCachesIfSafe();
            } catch {
              // Keep restored legacy hub and source caches until fresh hub + assets succeed.
            }
          })()
        );
      } else {
        await pagesCache.put(canonicalKey, response.clone());
        await prunePagesCache(pagesCache, MAX_PAGES_ENTRIES);
      }
    }
    return response;
  } catch {
    const exactMatch =
      (await pagesCache.match(canonicalKey)) ||
      (await pagesCache.match(request));
    if (exactMatch) {
      return exactMatch;
    }

    const legacyExactMatch = await matchInLegacyCaches(
      "mzp-pages-",
      PAGES_CACHE,
      [canonicalKey, request]
    );
    if (legacyExactMatch) {
      return legacyExactMatch;
    }

    if (canonicalKey !== url.pathname) {
      const pathnameFallback = await pagesCache.match(url.pathname);
      if (pathnameFallback) {
        return pathnameFallback;
      }

      const legacyPathnameFallback = await matchInLegacyCaches(
        "mzp-pages-",
        PAGES_CACHE,
        [url.pathname]
      );
      if (legacyPathnameFallback) {
        return legacyPathnameFallback;
      }
    }

    if (/^\/hymns\/\d+\/?$/.test(url.pathname)) {
      const hymnalShell = await pagesCache.match("/hymns");
      if (hymnalShell) {
        return hymnalShell;
      }
    }

    const offlineFallback = await pagesCache.match("/offline");
    if (offlineFallback) {
      return offlineFallback;
    }

    return new Response(
      "<!doctype html><html lang='en'><body style='font-family:sans-serif;padding:2rem;background:#0b1d3a;color:#fff'><h1>You are offline</h1><p>Reconnect briefly to load RCCG Mount Zion Parish resources.</p></body></html>",
      {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }
    );
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // Strict security exclusions: cross-origin (including Supabase), /admin/*, /api/*, /project/*
  if (url.origin !== self.location.origin) {
    return;
  }
  if (isExcludedPath(url.pathname)) {
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(handleStaticAsset(request, url));
    return;
  }

  if (isImageOptimizer(url.pathname)) {
    event.respondWith(handleImageOptimizer(event, request, url));
    return;
  }

  if (isRscRequest(request, url)) {
    event.respondWith(handleRscFetch(event, request, url));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(event, request, url));
  }
});
