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

test.describe("Sprint 2A: Word & Devotionals Hub, Segments Manager & Tiptap Rich Text", () => {
  test("Public /sermons renders seeded segments, Daily Devotional spotlight, unknown ?segment fallback & zero mobile overflow", async ({
    page,
  }) => {
    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const dailyTitle = `${E2E_PREFIX} Daily Spotlight Fixture ${runTag}`;
    const dailySlug = `${E2E_SLUG_PREFIX}daily-${runTag}`;
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    try {
      await cleanupE2EData(adminClient);

      const { data: dailySeg, error: segErr } = await adminClient
        .from("word_segments")
        .select("id")
        .eq("slug", "daily-devotionals")
        .single();
      if (segErr || !dailySeg) throw segErr ?? new Error("Missing daily segment");

      const { error: seedErr } = await adminClient.from("sermons").insert({
        segment_id: dailySeg.id,
        title: dailyTitle,
        slug: dailySlug,
        preacher: "Pastor E.A. Adeboye",
        scripture_reference: "Psalm 23:1-6",
        memory_verse: "The joy of the Lord is your strength.",
        attribution: "Open Heavens Test Fixture",
        sermon_date: "2099-01-01",
        devotional_text:
          "Fixture devotional text ensuring Spotlight renders deterministically on fresh databases.",
        is_published: true,
      });
      if (seedErr) throw seedErr;

      await page.goto("/sermons", { waitUntil: "load" });
      const segmentNav = page.getByRole("navigation", {
        name: "Word and devotional segments",
      });
      await expect(segmentNav).toBeVisible();
      await expect(segmentNav.getByRole("link", { name: "All" })).toHaveAttribute(
        "aria-current",
        "page"
      );
      await expect(
        segmentNav.getByRole("link", { name: "Sermons" })
      ).toBeVisible();
      await expect(
        segmentNav.getByRole("link", { name: "Weekly Services" })
      ).toBeVisible();
      await expect(
        segmentNav.getByRole("link", { name: "Daily Devotionals" })
      ).toBeVisible();

      await expect(
        page.getByTestId("daily-devotional-spotlight")
      ).toBeVisible();
      await expect(
        page.getByTestId("daily-devotional-spotlight")
      ).toContainText(dailyTitle);

      // Unknown ?segment= falls back cleanly to All
      await page.goto("/sermons?segment=does-not-exist", {
        waitUntil: "load",
      });
      await expect(segmentNav.getByRole("link", { name: "All" })).toHaveAttribute(
        "aria-current",
        "page"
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

  test("Client-side sermon Link caches HTML for offline direct reload and RecentOfflineReadings navigation", async ({
    page,
    context,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-360",
      "Run offline SW sermon caching verification once on mobile-360"
    );
    test.setTimeout(60000);

    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const dailyTitle = `${E2E_PREFIX} Offline Cached Reading ${runTag}`;
    const dailySlug = `${E2E_SLUG_PREFIX}offline-${runTag}`;

    try {
      await cleanupE2EData(adminClient);

      const { data: dailySeg, error: segErr } = await adminClient
        .from("word_segments")
        .select("id")
        .eq("slug", "daily-devotionals")
        .single();
      if (segErr || !dailySeg) throw segErr ?? new Error("Missing daily segment");

      const { error: seedErr } = await adminClient.from("sermons").insert({
        segment_id: dailySeg.id,
        title: dailyTitle,
        slug: dailySlug,
        preacher: "Pastor",
        sermon_date: "2099-01-02",
        devotional_text:
          "Offline-ready devotional content cached via client-side RSC HTML warming.",
        is_published: true,
      });
      if (seedErr) throw seedErr;

      await page.goto("/sermons", { waitUntil: "load" });
      await page.waitForFunction(() =>
        Boolean("serviceWorker" in navigator && navigator.serviceWorker.controller)
      );

      // Clear sermon caches and wait briefly so Next.js viewport Link prefetch finishes before clicking,
      // verifying production prefetched navigation still warms mzp-pages-v3 via SW WARM_PAGE.
      await page.evaluate(async () => {
        await Promise.all([
          caches.delete("mzp-pages-v3"),
          caches.delete("mzp-rsc-v3"),
        ]);
        window.localStorage.removeItem("mzp_recent_word_v1");
      });

      const sermonLink = page.getByRole("link", { name: `Read: ${dailyTitle}` });
      await sermonLink.scrollIntoViewIfNeeded();
      await sermonLink.hover();
      await page.waitForTimeout(350);

      await sermonLink.click();
      await expect(page).toHaveURL(new RegExp(`/sermons/${dailySlug}$`), {
        timeout: 15000,
      });
      await expect(
        page.getByRole("heading", { level: 1, name: dailyTitle })
      ).toBeVisible();

      // Wait until BOTH cache write and verified history entry exist (meaning WARM_PAGE + cache check succeeded)
      await expect
        .poll(
          async () =>
            page.evaluate(
              async ({ path, slug }) => {
                const cache = await caches.open("mzp-pages-v3");
                const detailHit = await cache.match(path);
                const rawHistory = window.localStorage.getItem(
                  "mzp_recent_word_v1"
                );
                const parsed = rawHistory ? JSON.parse(rawHistory) : [];
                const recorded =
                  Array.isArray(parsed) &&
                  parsed.some(
                    (entry) =>
                      entry &&
                      typeof entry === "object" &&
                      entry.slug === slug
                  );
                return Boolean(detailHit && recorded);
              },
              { path: `/sermons/${dailySlug}`, slug: dailySlug }
            ),
          {
            message:
              "Expected SW to warm sermon detail HTML in mzp-pages-v3 before recording recent offline history",
            timeout: 20000,
          }
        )
        .toBe(true);

      // Re-warm /sermons hub page so reloading /sermons offline after clearing mzp-pages-v3 above works reliably
      await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        const worker = navigator.serviceWorker.controller ?? reg.active;
        if (!worker) return;
        await new Promise<void>((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => {
            channel.port1.close();
            resolve();
          };
          worker.postMessage({ type: "WARM_CORE_ASSETS", routes: ["/sermons"] }, [
            channel.port2,
          ]);
        });
      });

      await context.setOffline(true);

      // 1. Direct reload/navigation to /sermons/<slug> while offline serves cached HTML
      await page.goto(`/sermons/${dailySlug}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByRole("heading", { level: 1, name: dailyTitle })
      ).toBeVisible({ timeout: 10000 });
      await expect(page.getByText("Reading Offline")).toBeVisible();

      // 2. Navigate to /sermons offline, drop RSC cache to simulate empty router/RSC cache, and click RecentOfflineReadings link
      await page.goto("/sermons", { waitUntil: "domcontentloaded" });
      await page.evaluate(async () => {
        await caches.delete("mzp-rsc-v3");
      });
      const recentCard = page.getByTestId("recent-offline-readings");
      await expect(recentCard).toBeVisible({ timeout: 10000 });
      await recentCard.getByRole("link").filter({ hasText: dailyTitle }).click();
      await expect(
        page.getByRole("heading", { level: 1, name: dailyTitle })
      ).toBeVisible({ timeout: 10000 });

      // 3. Inject an uncached stale slug into localStorage and confirm /sermons RecentOfflineReadings filters it out
      await page.goto("/sermons", { waitUntil: "domcontentloaded" });
      await page.evaluate(() => {
        const raw = window.localStorage.getItem("mzp_recent_word_v1");
        const parsed = raw ? JSON.parse(raw) : [];
        const list = Array.isArray(parsed) ? parsed : [];
        list.unshift({
          slug: "uncached-never-stored-slug",
          title: "Uncached Ghost Entry",
          segmentName: "Daily Devotionals",
          sermonDate: "2099-01-01",
        });
        window.localStorage.setItem("mzp_recent_word_v1", JSON.stringify(list));
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      const recentAfterFilter = page.getByTestId("recent-offline-readings");
      await expect(recentAfterFilter).toBeVisible({ timeout: 10000 });
      await expect(recentAfterFilter).not.toContainText("Uncached Ghost Entry");
      await expect(recentAfterFilter).toContainText(dailyTitle);
    } finally {
      await context.setOffline(false);
      await cleanupE2EData(adminClient);
    }
  });

  test("Admin creates custom segment, authors rich-text devotional with Tiptap, verifies reader A-/A+ & WhatsApp share, and guards segment deletion", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440",
      "Run full authenticated Tiptap & segment CRUD E2E once on desktop-1440"
    );
    test.setTimeout(90000);

    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tempEmail = `e2e-word-${runTag}@rccgmzp.test`;
    const tempPassword = `E2e-Word-${runTag}!7m`;
    const segName = `${E2E_PREFIX} Sunday School ${runTag}`;
    const segShort = `School ${runTag.slice(-4)}`;
    const entryTitle = `${E2E_PREFIX} Victory Through Faith ${runTag}`;
    const memoryVerse =
      "For whatsoever is born of God overcometh the world. — 1 John 5:4";
    const attribution = "RCCG Sunday School Manual";

    let createdUserId: string | null = null;
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    try {
      await cleanupE2EData(adminClient);

      const { data: userData, error: userErr } =
        await adminClient.auth.admin.createUser({
          email: tempEmail,
          password: tempPassword,
          email_confirm: true,
        });
      if (userErr || !userData.user) {
        throw userErr ?? new Error("Failed to create temp admin");
      }
      createdUserId = userData.user.id;

      const { error: profileErr } = await adminClient
        .from("admin_profiles")
        .insert({
          id: createdUserId,
          email: tempEmail,
          full_name: `${E2E_PREFIX} Word Admin`,
          role: "editor",
          is_active: true,
        });
      if (profileErr) throw profileErr;

      // 1. Sign in
      await page.goto("/admin/login", { waitUntil: "load" });
      await page.getByLabel("Email address").fill(tempEmail);
      await page.getByRole("textbox", { name: "Password" }).fill(tempPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 });

      // 2. Create custom segment in /admin/sermons/segments & verify failed validation preserves fields
      await page.goto("/admin/sermons/segments", { waitUntil: "load" });
      await page.getByLabel(/Segment Name/i).fill(segName);
      await page.getByLabel(/Description/i).fill("Weekly Sunday School study manual.");
      // Omit short_label to trigger validation error and assert entered values stay preserved
      await page.getByRole("button", { name: "Create Segment" }).click();
      await expect(
        page.getByText("Please fix the highlighted segment fields before saving.")
      ).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByLabel(/Segment Name/i)).toHaveValue(segName);
      await expect(page.getByLabel(/Description/i)).toHaveValue(
        "Weekly Sunday School study manual."
      );

      await page.getByLabel(/Compact Tab Label/i).fill(segShort);
      await page.getByRole("button", { name: "Create Segment" }).click();

      await expect(page.getByText(`Segment "${segName}" created.`)).toBeVisible(
        { timeout: 10000 }
      );
      await expect(page.locator("table")).toContainText(segName);

      // 3. Open /admin/sermons/new & test < 20 chars inline validation beneath editor
      await page.goto("/admin/sermons/new", { waitUntil: "load" });
      await page.getByLabel(/Content Segment/i).selectOption({ label: segName });
      await page.getByLabel(/^Title/i).fill(entryTitle);
      await page.getByLabel(/Preacher \/ Author/i).fill("Sunday School Board");
      await page.getByLabel(/Source \/ Attribution/i).fill(attribution);
      await page.getByLabel(/Memory Verse/i).fill(memoryVerse);

      const editorTextbox = page.locator("#sermon-rich-body");
      await expect(editorTextbox).toBeVisible();
      await editorTextbox.click();
      await page.keyboard.type("Too short");

      await page.getByRole("button", { name: "Save Entry" }).click();
      await expect(page.locator("#sermon-body-error")).toContainText(
        "at least 20 characters",
        { timeout: 10000 }
      );

      // 4. Author full rich-text using Tiptap toolbar
      await editorTextbox.click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.press("Backspace");

      const toolbar = page.getByRole("toolbar", {
        name: "Rich-text formatting",
      });
      await toolbar.getByRole("button", { name: "Heading 2" }).click();
      await toolbar.getByRole("button", { name: "Align center" }).click();
      await page.keyboard.type("Lesson Outline");
      await page.keyboard.press("Enter");

      await toolbar.getByRole("button", { name: "Bold" }).click();
      await page.keyboard.type("Key Truth: ");
      await toolbar.getByRole("button", { name: "Bold" }).click();
      await toolbar.getByRole("button", { name: "Italic" }).click();
      await page.keyboard.type("Faith anchors our walk in Christ.");
      await toolbar.getByRole("button", { name: "Italic" }).click();
      await page.keyboard.press("Enter");

      await toolbar.getByRole("button", { name: "Underline" }).click();
      await page.keyboard.type("Read further");
      await page.keyboard.press("Shift+Home");
      await toolbar.getByRole("button", { name: "Insert or edit link" }).click();
      await page.getByLabel("Destination URL").fill("https://rccgmzp.com");
      await page.getByRole("button", { name: "Apply Link" }).click();
      await expect(editorTextbox).toBeFocused();
      await page.keyboard.press("End");
      await toolbar.getByRole("button", { name: "Underline" }).click();
      await page.keyboard.press("Enter");

      await toolbar.getByRole("button", { name: "Blockquote" }).click();
      await page.keyboard.type("Stand firm on the promises of God.");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");

      await toolbar.getByRole("button", { name: "Bullet list" }).click();
      await page.keyboard.type("Pray daily with thanksgiving");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");

      // Collapsed selection with no active link inserts the URL as linked text instead of closing silently
      await toolbar.getByRole("button", { name: "Insert or edit link" }).click();
      await page
        .getByLabel("Destination URL")
        .fill("https://rccgmzp.com/hymns");
      await page.getByRole("button", { name: "Apply Link" }).click();
      await expect(editorTextbox).toBeFocused();
      await expect(
        editorTextbox.locator('a[href="https://rccgmzp.com/hymns"]')
      ).toContainText("https://rccgmzp.com/hymns");

      await page.getByRole("button", { name: "Save Entry" }).click();
      await expect(page).toHaveURL(/\/admin\/sermons$/, { timeout: 15000 });

      // 5. Verify populated segment shows "In use (1)" delete guard
      await page.goto("/admin/sermons/segments", { waitUntil: "load" });
      const segRow = page.locator("tr").filter({ hasText: segName });
      await expect(segRow.getByRole("button", { name: /In use \(1\)/i })).toBeDisabled();

      // 6. Visit public /sermons?segment=... & verify rendered rich text + A-/A+ + WhatsApp
      await page.goto("/sermons", { waitUntil: "load" });
      await page
        .getByRole("navigation", { name: "Word and devotional segments" })
        .getByRole("link", { name: segShort })
        .click();

      await expect(page.locator("main")).toContainText(entryTitle);
      await expect(page.locator("main")).toContainText(memoryVerse);

      await page.getByRole("link", { name: `Read: ${entryTitle}` }).click();
      await expect(page).toHaveURL(/\/sermons\//, { timeout: 10000 });

      await expect(page.getByTestId("memory-verse-callout")).toContainText(
        memoryVerse
      );

      const readerBody = page.getByTestId("word-reader-body");
      await expect(readerBody.locator("h2")).toContainText("Lesson Outline");
      await expect(readerBody.locator("h2")).toHaveClass(/text-center/);
      await expect(readerBody.locator("strong")).toContainText("Key Truth:");
      await expect(readerBody.locator("em")).toContainText(
        "Faith anchors our walk in Christ."
      );
      await expect(readerBody.locator("u")).toContainText("Read further");
      await expect(
        readerBody.locator('a[href="https://rccgmzp.com"]')
      ).toHaveAttribute("rel", "noopener noreferrer");
      await expect(
        readerBody.locator('a[href="https://rccgmzp.com/hymns"]')
      ).toContainText("https://rccgmzp.com/hymns");
      await expect(readerBody.locator("blockquote")).toContainText(
        "Stand firm on the promises of God."
      );
      await expect(readerBody.locator("ul li")).toContainText(
        "Pray daily with thanksgiving"
      );

      // Verify proportional A-/A+ scaling on both h2 and p
      const beforeSizes = await readerBody.evaluate((el) => {
        const h2 = el.querySelector("h2");
        const p = el.querySelector("p");
        return {
          h2: h2 ? Number.parseFloat(getComputedStyle(h2).fontSize) : 0,
          p: p ? Number.parseFloat(getComputedStyle(p).fontSize) : 0,
        };
      });

      await page.getByRole("button", { name: "Increase text size" }).click();
      await page.getByRole("button", { name: "Increase text size" }).click();

      const afterSizes = await readerBody.evaluate((el) => {
        const h2 = el.querySelector("h2");
        const p = el.querySelector("p");
        return {
          h2: h2 ? Number.parseFloat(getComputedStyle(h2).fontSize) : 0,
          p: p ? Number.parseFloat(getComputedStyle(p).fontSize) : 0,
        };
      });

      expect(afterSizes.p).toBeGreaterThan(beforeSizes.p);
      expect(afterSizes.h2).toBeGreaterThan(beforeSizes.h2);

      // Verify WhatsApp share URL contains segment, title, memory verse & link
      const waHref = await page
        .getByRole("link", { name: /Share to WhatsApp/i })
        .getAttribute("href");
      expect(waHref).toBeTruthy();
      const decodedWa = decodeURIComponent(waHref ?? "");
      expect(decodedWa).toContain(segName);
      expect(decodedWa).toContain(entryTitle);
      expect(decodedWa).toContain(memoryVerse);
      expect(decodedWa).toContain("/sermons/");

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await cleanupE2EData(adminClient);
      if (createdUserId) {
        await adminClient.from("admin_profiles").delete().eq("id", createdUserId);
        await adminClient.auth.admin.deleteUser(createdUserId);
      }
    }
  });
});
