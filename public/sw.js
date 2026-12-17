const CACHE_VERSION = "v1";
const STATIC_CACHE = `mzp-static-${CACHE_VERSION}`;
const PAGES_CACHE = `mzp-pages-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  "/offline",
  "/hymns",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/images/rccg-site-icon.png",
  "/images/mount-zion-mark.svg",
];

const CORE_PUBLIC_ROUTES = new Set(["/", "/hymns", "/give", "/about"]);

function isExcludedPath(pathname) {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/project" ||
    pathname.startsWith("/project/")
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

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const staticCache = await caches.open(STATIC_CACHE);
      const pagesCache = await caches.open(PAGES_CACHE);
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const response = await fetch(url, { cache: "reload" });
          if (!response || !response.ok) return;
          if (url === "/offline" || url === "/hymns") {
            await pagesCache.put(url, response.clone());
          } else {
            await staticCache.put(url, response.clone());
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name !== STATIC_CACHE && name !== PAGES_CACHE)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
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

async function handleStaticAsset(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok && response.type === "basic") {
    cache.put(request, response.clone());
  }
  return response;
}

async function handleNavigation(request, url) {
  const pagesCache = await caches.open(PAGES_CACHE);

  try {
    const response = await fetchWithTimeout(request, 3500);
    if (
      response &&
      response.ok &&
      response.type === "basic" &&
      (CORE_PUBLIC_ROUTES.has(url.pathname) ||
        url.pathname.startsWith("/hymns/") ||
        url.pathname === "/offline")
    ) {
      pagesCache.put(url.pathname, response.clone());
    }
    return response;
  } catch {
    const exactMatch =
      (await pagesCache.match(url.pathname)) || (await pagesCache.match(request));
    if (exactMatch) {
      return exactMatch;
    }

    // Refinement 1: Any uncached offline navigation to /hymns/<number> falls back
    // directly to the cached /hymns shell, which hydrates the hymn from IndexedDB.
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
    event.respondWith(handleStaticAsset(request));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request, url));
  }
});
