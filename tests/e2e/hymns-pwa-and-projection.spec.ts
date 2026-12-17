import { expect, test } from "@playwright/test";
import {
  cleanupE2EData,
  createTestSupabaseClients,
  E2E_PREFIX,
} from "../helpers/load-env";

test.describe("Sprint 1: PWA, Offline Hymnal, Bulk Import & OBS Live Projection", () => {
  test("Manifest, SW headers, and SiteHeader single-row fit across desktop breakpoints", async ({
    page,
    request,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440",
      "Run multi-viewport header & PWA endpoint assertions once"
    );

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifestJson = await manifestRes.json();
    expect(manifestJson.name).toBe("RCCG Mount Zion Parish");
    expect(manifestJson.short_name).toBe("RCCG MZP");
    expect(manifestJson.display).toBe("standalone");
    expect(manifestJson.theme_color).toBe("#0b1d3a");
    expect(manifestJson.icons.length).toBeGreaterThanOrEqual(4);

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()["cache-control"]).toContain("no-store");

    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto("/", { waitUntil: "load" });
    await expect(
      page.locator('header nav[aria-label="Primary"]')
    ).toBeVisible();

    for (const width of [1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      );

      const headerMetrics = await page.evaluate(() => {
        const overflow =
          document.documentElement.scrollWidth > window.innerWidth;
        const links = Array.from(
          document.querySelectorAll('header nav[aria-label="Primary"] a')
        );
        const tops = links.map((el) =>
          Math.round(el.getBoundingClientRect().top)
        );
        const heights = links.map((el) =>
          Math.round(el.getBoundingClientRect().height)
        );
        const minTop = Math.min(...tops);
        const maxTop = Math.max(...tops);
        return {
          overflow,
          linkCount: links.length,
          topSpread: maxTop - minTop,
          maxHeight: Math.max(...heights),
        };
      });

      expect(headerMetrics.overflow).toBe(false);
      expect(headerMetrics.linkCount).toBeGreaterThanOrEqual(10); // 9 nav links + Give Online CTA
      expect(headerMetrics.topSpread).toBeLessThanOrEqual(2);
      expect(headerMetrics.maxHeight).toBeLessThanOrEqual(48);
    }
  });

  test("Offline-first /hymns search, Yoruba diacritics, and unvisited /hymns/[number] offline reading", async ({
    page,
    context,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-360",
      "Run offline mobile PWA flow on mobile-360"
    );

    const { adminClient } = createTestSupabaseClients();
    const testHymnNum = 9901;

    try {
      await cleanupE2EData(adminClient);
      const { error: seedError } = await adminClient.from("hymns").upsert(
        {
          hymn_number: testHymnNum,
          category: "Thanksgiving",
          title_en: `${E2E_PREFIX} Great Is Thy Faithfulness`,
          stanzas_en: [
            {
              number: 1,
              lines: [
                "Great is Thy faithfulness, O God my Father",
                "There is no shadow of turning with Thee",
              ],
            },
          ],
          chorus_en: ["Great is Thy faithfulness! Morning by morning"],
          title_yo: "Olóòótọ́ Ni Ọ́ Ọlọ́run",
          stanzas_yo: [
            {
              number: 1,
              lines: [
                "Olóòótọ́ ni Ọ́, Ọlọ́run Baba wa",
                "Ǹjẹ́ àánú Rẹ kò lópin láéláé",
              ],
            },
          ],
          chorus_yo: ["Olóòótọ́ ni Ọ́, l’óòjọ́mọ́"],
          is_published: true,
        },
        { onConflict: "hymn_number" }
      );
      expect(seedError).toBeNull();

      await page.goto("/hymns", { waitUntil: "load" });
      await page.waitForFunction(async () => {
        if (!("serviceWorker" in navigator)) return false;
        await navigator.serviceWorker.ready;
        return Boolean(navigator.serviceWorker.controller);
      });
      await expect(
        page.getByText(/Offline Ready · [1-9]\d* Hymns/i)
      ).toBeVisible({
        timeout: 15000,
      });

      // Reload once under SW control to verify persistent IndexedDB + page cache
      await page.reload({ waitUntil: "load" });
      await expect(
        page.getByText(/Offline Ready · [1-9]\d* Hymns/i)
      ).toBeVisible({
        timeout: 15000,
      });

      // Switch offline and verify NFD diacritic-insensitive search ("Olorun" -> "Ọlọ́run", "nje" -> "Ǹjẹ́")
      await context.setOffline(true);

      const searchInput = page.getByLabel(
        /Search by hymn number, English\/Yorùbá title, or lyrics/i
      );
      await searchInput.fill("Olorun nje");
      await expect(
        page.getByText(`#${testHymnNum}`, { exact: true })
      ).toBeVisible();

      // Click hymn while offline -> renders reader in-place from IndexedDB without failing RSC fetch
      await page
        .getByRole("link", { name: new RegExp(`Read Hymn #${testHymnNum}`) })
        .click();
      await expect(page).toHaveURL(new RegExp(`/hymns/${testHymnNum}$`));
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: `${E2E_PREFIX} Great Is Thy Faithfulness`,
        })
      ).toBeVisible();

      // Switch to Yoruba and verify diacritics + normalized Ǹjẹ́ render cleanly
      await page.getByRole("button", { name: /Yorùbá/i }).click();
      await expect(page.locator("article")).toContainText("Ọlọ́run Baba wa");

      // Also verify direct navigation to unvisited /hymns/9901 offline uses SW /hymns shell + IndexedDB
      await page.goto(`/hymns/${testHymnNum}`, { waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("heading", { name: /Olóòótọ́|Great Is Thy Faithfulness/i })
      ).toBeVisible({ timeout: 10000 });
    } finally {
      await context.setOffline(false);
      await cleanupE2EData(adminClient);
    }
  });

  test("Admin 3-mode bulk importer, unauthenticated API 401 guard, and OBS /project/live sync + transparent lower-third", async ({
    browser,
    request,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440",
      "Run multi-context presenter & OBS broadcast suite once on desktop-1440"
    );

    // 1. Unauthenticated /api/admin/* calls must return 401 JSON (not HTML redirect)
    const unauthImport = await request.post("/api/admin/hymns/import", {
      data: { mode: "english_only", dryRun: true, items: [] },
    });
    expect(unauthImport.status()).toBe(401);

    const unauthPresenter = await request.patch("/api/admin/presenter/state", {
      data: {
        mode: "logo",
        active_hymn_number: null,
        language: "en",
        slide_type: "title",
        stanza_index: 0,
        custom_notice: null,
        qr_overlay: "none",
        font_scale: "normal",
        queue: [],
        revision: 1,
      },
    });
    expect(unauthPresenter.status()).toBe(401);

    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tempEmail = `e2e-pres-${runTag}@rccgmzp.test`;
    const tempPassword = `E2e-Pres-${runTag}!8z`;
    const hymnNum = 9902;
    let createdUserId: string | null = null;

    const { data: initialProjRow } = await adminClient
      .from("live_projection_state")
      .select("*")
      .eq("id", 1)
      .single();

    const adminContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const obsContext = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const adminPage = await adminContext.newPage();
    const obsPage = await obsContext.newPage();

    try {
      const { data: userData, error: userErr } =
        await adminClient.auth.admin.createUser({
          email: tempEmail,
          password: tempPassword,
          email_confirm: true,
        });
      if (userErr || !userData.user) throw userErr ?? new Error("User fail");
      createdUserId = userData.user.id;

      await adminClient.from("admin_profiles").insert({
        id: createdUserId,
        email: tempEmail,
        full_name: `${E2E_PREFIX} Media Admin`,
        role: "editor",
        is_active: true,
      });

      // Sign in on adminContext
      await adminPage.goto("/admin/login", { waitUntil: "load" });
      await adminPage.getByLabel("Email address").fill(tempEmail);
      await adminPage.getByRole("textbox", { name: "Password" }).fill(tempPassword);
      await adminPage.getByRole("button", { name: "Sign in" }).click();
      await expect(adminPage).toHaveURL(/\/admin$/, { timeout: 15000 });

      // 2. Test Bulk Importer: english_only -> yoruba_only merge -> english_only re-update preserving Yoruba
      await adminPage.goto("/admin/hymns", { waitUntil: "load" });
      await adminPage.getByRole("button", { name: "Bulk JSON Importer" }).click();

      const jsonInput = adminPage.getByLabel(/JSON Array Payload/i);
      await jsonInput.fill(
        JSON.stringify([
          {
            hymn_number: hymnNum,
            title_en: `${E2E_PREFIX} Blessed Assurance`,
            stanzas_en: [
              {
                number: 1,
                lines: ["Blessed assurance, Jesus is mine!"],
              },
            ],
            chorus_en: ["This is my story, this is my song"],
            is_published: true,
          },
        ])
      );
      await adminPage
        .getByRole("button", { name: "Validate & Dry-Run Preview" })
        .click();
      await expect(adminPage.getByText(/To Insert: 1/)).toBeVisible();
      await adminPage
        .getByRole("button", { name: /Confirm & Commit Import/i })
        .click();
      await expect(adminPage.getByText(/Import Committed/i)).toBeVisible();

      // Switch to yoruba_only merge
      await adminPage.getByText("Yorùbá Only (Merge)").click();
      await jsonInput.fill(
        JSON.stringify([
          {
            hymn_number: hymnNum,
            title_yo: "Ìdánilójú Tí A Bùkún",
            stanzas_yo: [
              {
                number: 1,
                lines: ["Ìdánilójú, Jésù ni t’èmi!"],
              },
            ],
            chorus_yo: ["Èyí n’ìtàn mi, èyí l’orin mi"],
          },
        ])
      );
      await adminPage
        .getByRole("button", { name: "Validate & Dry-Run Preview" })
        .click();
      await expect(adminPage.getByText(/To Update: 1/)).toBeVisible();
      await adminPage
        .getByRole("button", { name: /Confirm & Commit Import/i })
        .click();
      await expect(adminPage.getByText(/Import Committed/i)).toBeVisible();

      // Re-run english_only update and confirm Yoruba lyrics remain intact in DB
      await adminPage.getByText("English Only", { exact: true }).click();
      await jsonInput.fill(
        JSON.stringify([
          {
            hymn_number: hymnNum,
            title_en: `${E2E_PREFIX} Blessed Assurance Updated`,
            stanzas_en: [
              {
                number: 1,
                lines: ["Blessed assurance, Jesus is mine!"],
              },
            ],
            chorus_en: ["This is my story, this is my song"],
            is_published: true,
          },
        ])
      );
      await adminPage
        .getByRole("button", { name: "Validate & Dry-Run Preview" })
        .click();
      await adminPage
        .getByRole("button", { name: /Confirm & Commit Import/i })
        .click();
      await expect(adminPage.getByText(/Import Committed/i)).toBeVisible();

      const { data: mergedRow } = await adminClient
        .from("hymns")
        .select("title_en, title_yo")
        .eq("hymn_number", hymnNum)
        .single();
      expect(mergedRow?.title_en).toBe(`${E2E_PREFIX} Blessed Assurance Updated`);
      expect(mergedRow?.title_yo).toBe("Ìdánilójú Tí A Bùkún");

      // 3. Open /project/live and /admin/presenter side by side
      await obsPage.goto("/project/live", { waitUntil: "load" });
      await adminPage.goto("/admin/presenter", { waitUntil: "load" });
      await expect(
        adminPage.getByText("Realtime Broadcast Active")
      ).toBeVisible({ timeout: 15000 });

      // Search & launch hymn #9902 live
      await adminPage.getByLabel("Search hymns for presenter").fill(String(hymnNum));
      await adminPage.getByRole("button", { name: "Live", exact: true }).click();

      await expect(obsPage.locator('[data-testid="projection-stage"]')).toContainText(
        `HYMN #${hymnNum}`,
        { timeout: 10000 }
      );

      // Advance via ArrowRight to Verse 1, then 'c' to Chorus, then 'y' to Yoruba
      await adminPage.keyboard.press("ArrowRight");
      await expect(obsPage.locator('[data-testid="projection-stage"]')).toContainText(
        "Blessed assurance, Jesus is mine!",
        { timeout: 10000 }
      );

      await adminPage.keyboard.press("y");
      await expect(obsPage.locator('[data-testid="projection-stage"]')).toContainText(
        "Ìdánilójú, Jésù ni t’èmi!",
        { timeout: 10000 }
      );

      // Toggle Lower-Third ('m') & Hymns QR ('q') and verify transparent html/body + context-aware QR
      await adminPage.keyboard.press("m");
      await expect(
        obsPage.locator('[data-projection-mode="lower_third"]')
      ).toBeVisible({ timeout: 10000 });

      const bgColor = await obsPage.evaluate(() => ({
        htmlBg: getComputedStyle(document.documentElement).backgroundColor,
        bodyBg: getComputedStyle(document.body).backgroundColor,
      }));
      expect(bgColor.htmlBg).toBe("rgba(0, 0, 0, 0)");
      expect(bgColor.bodyBg).toBe("rgba(0, 0, 0, 0)");

      await adminPage.keyboard.press("q");
      const qrCard = obsPage.getByTestId("projection-qr-overlay");
      await expect(qrCard).toBeVisible({ timeout: 10000 });
      await expect(qrCard).toContainText(`Scan for Hymn #${hymnNum}`);
      expect(await qrCard.getAttribute("data-qr-url")).toContain(
        `/hymns/${hymnNum}`
      );

      // Reload /project/live and confirm persisted DB state restores immediately
      await obsPage.waitForTimeout(300);
      await obsPage.reload({ waitUntil: "load" });
      await expect(
        obsPage.locator('[data-projection-mode="lower_third"]')
      ).toBeVisible({ timeout: 10000 });
      await expect(obsPage.locator('[data-testid="projection-stage"]')).toContainText(
        "Ìdánilójú, Jésù ni t’èmi!"
      );
    } finally {
      await adminContext.close();
      await obsContext.close();
      if (initialProjRow) {
        await adminClient
          .from("live_projection_state")
          .update({
            mode: initialProjRow.mode,
            active_hymn_number: initialProjRow.active_hymn_number,
            language: initialProjRow.language,
            slide_type: initialProjRow.slide_type,
            stanza_index: initialProjRow.stanza_index,
            custom_notice: initialProjRow.custom_notice,
            qr_overlay: initialProjRow.qr_overlay,
            font_scale: initialProjRow.font_scale,
            queue: initialProjRow.queue,
            revision: initialProjRow.revision,
          })
          .eq("id", 1);
      }
      await cleanupE2EData(adminClient);
      if (createdUserId) {
        await adminClient.from("admin_profiles").delete().eq("id", createdUserId);
        await adminClient.auth.admin.deleteUser(createdUserId);
      }
    }
  });
});
