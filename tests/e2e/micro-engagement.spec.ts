import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  cleanupE2EData,
  createTestSupabaseClients,
  E2E_PREFIX,
  E2E_SLUG_PREFIX,
} from "../helpers/load-env";

function trackRuntimeErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  return { consoleErrors, pageErrors };
}

test.describe("Sprint 3C: Frictionless Micro-Engagement (Amen, Bookmarks, Notes & /saved)", () => {
  test("Amen toggle persists across reloads, syncs Spotlight + archive card on /sermons, and toggles off cleanly", async ({
    page,
  }) => {
    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sermonTitle = `${E2E_PREFIX} Amen Sync Devotional ${runTag}`;
    const sermonSlug = `${E2E_SLUG_PREFIX}amen-${runTag}`;
    const testimonyTitle = `${E2E_PREFIX} Amen Testimony ${runTag}`;
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    try {
      await cleanupE2EData(adminClient);

      const { data: dailySeg, error: segErr } = await adminClient
        .from("word_segments")
        .select("id")
        .eq("slug", "daily-devotionals")
        .single();
      if (segErr || !dailySeg) throw segErr ?? new Error("Missing daily segment");

      const [sermonSeed, testimonySeed] = await Promise.all([
        adminClient.from("sermons").insert({
          segment_id: dailySeg.id,
          title: sermonTitle,
          slug: sermonSlug,
          preacher: "Pastor",
          scripture_reference: "Psalm 121:1-2",
          memory_verse: "My help comes from the LORD.",
          sermon_date: "2099-02-01",
          devotional_text:
            "Sprint 3C micro-engagement devotional verifying Amen toggle and same-page Spotlight sync.",
          is_published: true,
        }),
        adminClient.from("testimonies").insert({
          author_name: `${E2E_PREFIX} Rejoice Author`,
          category: "Thanksgiving",
          title: testimonyTitle,
          body: `${E2E_PREFIX} Thanking God for answered prayer and miraculous peace in our family.`,
          is_anonymous: true,
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "approved",
        }),
      ]);
      if (sermonSeed.error) throw sermonSeed.error;
      if (testimonySeed.error) throw testimonySeed.error;

      // 1. /sermons: same-page Spotlight + archive grid Amen count sync
      await page.goto("/sermons", { waitUntil: "load" });
      const spotlight = page.getByTestId("daily-devotional-spotlight");
      await expect(spotlight).toContainText(sermonTitle);

      const spotlightAmen = spotlight.getByTestId("amen-button");
      const cardAmen = page
        .locator("div.flex.h-full")
        .filter({ hasText: sermonTitle })
        .first()
        .getByTestId("amen-button");

      await expect(spotlightAmen).toHaveAttribute("aria-pressed", "false");
      await expect(spotlightAmen.getByTestId("amen-count")).toHaveText("0");
      await expect(cardAmen).toHaveAttribute("aria-pressed", "false");
      await expect(cardAmen.getByTestId("amen-count")).toHaveText("0");

      const sermonAmenPost = page.waitForResponse(
        (res) =>
          res.url().includes("/api/reactions/amen") &&
          res.request().method() === "POST"
      );
      await spotlightAmen.click();
      const postRes = await sermonAmenPost;
      expect(postRes.status()).toBe(200);

      await expect(spotlightAmen).toHaveAttribute("aria-pressed", "true");
      await expect(spotlightAmen.getByTestId("amen-count")).toHaveText("1");
      await expect(cardAmen).toHaveAttribute("aria-pressed", "true");
      await expect(cardAmen.getByTestId("amen-count")).toHaveText("1");

      // 2. Navigate to /sermons/[slug], verify persisted state across reload, then toggle off
      await page.goto(`/sermons/${sermonSlug}`, { waitUntil: "load" });
      const readerAmen = page
        .locator("#sermon-devotional")
        .getByTestId("amen-button");
      await expect(readerAmen).toHaveAttribute("aria-pressed", "true");
      await expect(readerAmen.getByTestId("amen-count")).toHaveText("1");

      await page.reload({ waitUntil: "load" });
      await expect(readerAmen).toHaveAttribute("aria-pressed", "true");
      await expect(readerAmen.getByTestId("amen-count")).toHaveText("1");

      const toggleOffPost = page.waitForResponse(
        (res) =>
          res.url().includes("/api/reactions/amen") &&
          res.request().method() === "POST"
      );
      await readerAmen.click();
      expect((await toggleOffPost).status()).toBe(200);
      await expect(readerAmen).toHaveAttribute("aria-pressed", "false");
      await expect(readerAmen.getByTestId("amen-count")).toHaveText("0");

      // 3. /testimonies: toggle Amen on and verify reload persistence
      await page.goto("/testimonies", { waitUntil: "load" });
      const testimonyCard = page
        .locator("article")
        .filter({ hasText: testimonyTitle });
      await expect(testimonyCard).toBeVisible();
      const testimonyAmen = testimonyCard.getByTestId("amen-button");

      const testAmenPost = page.waitForResponse(
        (res) =>
          res.url().includes("/api/reactions/amen") &&
          res.request().method() === "POST"
      );
      await testimonyAmen.click();
      expect((await testAmenPost).status()).toBe(200);
      await expect(testimonyAmen).toHaveAttribute("aria-pressed", "true");
      await expect(testimonyAmen.getByTestId("amen-count")).toHaveText("1");

      await page.reload({ waitUntil: "load" });
      const reloadedTestimonyAmen = page
        .locator("article")
        .filter({ hasText: testimonyTitle })
        .getByTestId("amen-button");
      await expect(reloadedTestimonyAmen).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      await expect(reloadedTestimonyAmen.getByTestId("amen-count")).toHaveText(
        "1"
      );

      const noOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(noOverflow).toBe(true);
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await cleanupE2EData(adminClient);
    }
  });

  test("On-device bookmarks, unmount-flushed study notes, /saved hub filters/search/export, hymn unbookmark sync & offline /saved", async ({
    page,
    context,
  }) => {
    test.setTimeout(90000);
    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sermonTitle = `${E2E_PREFIX} Study Note Sermon ${runTag}`;
    const sermonSlug = `${E2E_SLUG_PREFIX}notes-${runTag}`;
    const hymnNum = 9912;
    const hymnTitle = `${E2E_PREFIX} Be Thou My Vision`;
    const noteText = `Lord, anchor my heart in truth (${runTag}).`;
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    try {
      await cleanupE2EData(adminClient);

      const { data: sermonsSeg, error: segErr } = await adminClient
        .from("word_segments")
        .select("id")
        .eq("slug", "sermons")
        .single();
      if (segErr || !sermonsSeg) throw segErr ?? new Error("Missing sermons segment");

      const [sermonSeed, hymnSeed] = await Promise.all([
        adminClient.from("sermons").insert({
          segment_id: sermonsSeg.id,
          title: sermonTitle,
          slug: sermonSlug,
          preacher: "Pastor",
          sermon_date: "2099-02-02",
          devotional_text:
            "Sprint 3C study notes and bookmarking devotional for /saved hub verification.",
          is_published: true,
        }),
        adminClient.from("hymns").upsert(
          {
            hymn_number: hymnNum,
            category: "Devotion",
            title_en: hymnTitle,
            stanzas_en: [
              {
                number: 1,
                lines: ["Be Thou my Vision, O Lord of my heart"],
              },
            ],
            is_published: true,
          },
          { onConflict: "hymn_number" }
        ),
      ]);
      if (sermonSeed.error) throw sermonSeed.error;
      if (hymnSeed.error) throw hymnSeed.error;

      // 1. Bookmark hymn on /hymns/[number]
      await page.goto(`/hymns/${hymnNum}`, { waitUntil: "load" });
      const hymnSaveBtn = page.getByTestId("bookmark-button");
      await expect(hymnSaveBtn).toHaveAttribute("aria-pressed", "false");
      await hymnSaveBtn.click();
      await expect(hymnSaveBtn).toHaveAttribute("aria-pressed", "true");

      // 2. Bookmark sermon + type personal note + IMMEDIATELY navigate to /saved (tests unmount flush!)
      await page.goto(`/sermons/${sermonSlug}`, { waitUntil: "load" });
      const sermonSaveBtn = page
        .locator("#sermon-devotional")
        .getByTestId("bookmark-button");
      await sermonSaveBtn.click();
      await expect(sermonSaveBtn).toHaveAttribute("aria-pressed", "true");

      await page.getByRole("button", { name: /My Personal Notes/i }).click();
      const noteTextarea = page.getByLabel(/Reflection, prayer points/i);
      await noteTextarea.fill(noteText);
      // Immediately click "View all saved & notes" WITHOUT waiting 400ms debounce
      await page.getByRole("link", { name: /View all saved & notes/i }).click();
      await expect(page).toHaveURL(/\/saved$/, { timeout: 15000 });

      // 3. Verify BOTH hymn bookmark and sermon + flushed note appear on /saved
      await expect(page.getByTestId("saved-library-card")).toHaveCount(2);
      await expect(page.locator("main")).toContainText(hymnTitle);
      await expect(page.locator("main")).toContainText(sermonTitle);
      await expect(page.locator("main")).toContainText(noteText);

      // Filter pills
      await page.getByRole("button", { name: /Hymns \(1\)/i }).click();
      await expect(page.getByTestId("saved-library-card")).toHaveCount(1);
      await expect(page.locator("main")).toContainText(hymnTitle);

      await page.getByRole("button", { name: /My Notes \(1\)/i }).click();
      await expect(page.getByTestId("saved-library-card")).toHaveCount(1);
      await expect(page.locator("main")).toContainText(noteText);

      await page.getByRole("button", { name: /All \(2\)/i }).click();
      const searchBox = page.getByLabel(/Search saved titles and study notes/i);
      await searchBox.fill("anchor my heart");
      await expect(page.getByTestId("saved-library-card")).toHaveCount(1);
      await expect(page.locator("main")).toContainText(sermonTitle);
      await searchBox.fill("");

      // Export .txt trigger downloads valid file containing noteText
      const downloadPromise = page.waitForEvent("download");
      await page.getByTestId("export-notes-button").click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(
        /^rccg-mzp-my-notes-\d{4}-\d{2}-\d{2}\.txt$/
      );
      const downloadPath = await download.path();
      expect(downloadPath).toBeTruthy();
      const exportedText = fs.readFileSync(downloadPath!, "utf8");
      expect(exportedText).toContain(noteText);

      // Zero overflow check
      const noOverflowSaved = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(noOverflowSaved).toBe(true);

      // 4. Unbookmark hymn from /saved and confirm it stays removed on /hymns/[number]
      await page
        .getByRole("button", { name: `Remove "${hymnTitle}" from saved` })
        .click();
      await expect(page.getByTestId("saved-library-card")).toHaveCount(1);
      await page.goto(`/hymns/${hymnNum}`, { waitUntil: "load" });
      await expect(page.getByTestId("bookmark-button")).toHaveAttribute(
        "aria-pressed",
        "false"
      );

      // 5. Return to /sermons/[slug], confirm note auto-expands, Copy Note + two-step Clear Note
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.goto(`/sermons/${sermonSlug}`, { waitUntil: "load" });
      const expandedTextarea = page.getByLabel(/Reflection, prayer points/i);
      await expect(expandedTextarea).toBeVisible();
      await expect(expandedTextarea).toHaveValue(noteText);

      await page.getByRole("button", { name: "Copy Note" }).click();
      await expect(page.getByText("Note copied")).toBeVisible();
      const clipboardText = await page.evaluate(() =>
        navigator.clipboard.readText()
      );
      expect(clipboardText).toBe(noteText);

      await page.getByRole("button", { name: "Clear Note" }).click();
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(expandedTextarea).toHaveValue(noteText);

      await page.getByRole("button", { name: "Clear Note" }).click();
      await page.getByRole("button", { name: "Confirm Clear" }).click();
      await expect(expandedTextarea).toHaveValue("");

      // Assert zero console/page errors across the entire online journey first.
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);

      // 6. Verify /saved loads cleanly offline once SW v4 warms it
      await page.goto("/saved", { waitUntil: "load" });
      await page.waitForFunction(
        () =>
          Boolean("serviceWorker" in navigator && navigator.serviceWorker.controller) &&
          window.sessionStorage.getItem("mzp_sw_warmed_v4") === "1",
        null,
        { timeout: 30000 }
      );
      await context.setOffline(true);
      await page.goto("/saved", { waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("heading", { level: 1, name: "My Saved & Notes" })
      ).toBeVisible({ timeout: 10000 });
      await expect(page.locator("main")).toContainText(sermonTitle);

      // Next.js App Router automatically prefetches visible <Link> targets, which logs benign
      // RSC fetch errors while offline; assert zero other console or uncaught page errors.
      const unexpectedOfflineErrors = consoleErrors.filter(
        (msg) =>
          !msg.includes("Failed to fetch RSC payload") &&
          !msg.includes("Failed to load resource: net::ERR_FAILED") &&
          !msg.includes("net::ERR_INTERNET_DISCONNECTED")
      );
      expect(unexpectedOfflineErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await context.setOffline(false);
      await cleanupE2EData(adminClient);
    }
  });
});
