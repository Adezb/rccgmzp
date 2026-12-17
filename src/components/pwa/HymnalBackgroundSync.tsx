"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { syncHymnalCatalogIfNeeded } from "@/lib/offline/use-hymnal-sync";

/**
 * Silently checks /api/hymns/version on public app boot (deferred so Home LCP is untouched),
 * tab refocus, and reconnects so members have the latest hymnal in IndexedDB before Sunday.
 */
export function HymnalBackgroundSync() {
  const pathname = usePathname();

  useEffect(() => {
    // /hymns routes mount useHymnalSync directly; avoid duplicate boot triggers there.
    if (pathname === "/hymns" || pathname.startsWith("/hymns/")) {
      return;
    }

    const timer = window.setTimeout(() => {
      void syncHymnalCatalogIfNeeded(false);
    }, 1500);

    const handleOnline = () => {
      void syncHymnalCatalogIfNeeded(true);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncHymnalCatalogIfNeeded(false);
      }
    };

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [pathname]);

  return null;
}
