import { deflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import {
  cleanupE2EData,
  createTestSupabaseClients,
  E2E_PREFIX,
} from "../helpers/load-env";

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createPortraitPngBuffer(width: number, height: number): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      raw[px] = 197;
      raw[px + 1] = 155;
      raw[px + 2] = 39;
    }
  }
  const compressed = deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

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
    test.setTimeout(60000);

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
      await page.waitForFunction(() =>
        Boolean("serviceWorker" in navigator && navigator.serviceWorker.controller)
      );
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
        page.getByRole("heading", {
          level: 1,
          name: /Olóòótọ́|Great Is Thy Faithfulness/i,
        })
      ).toBeVisible({ timeout: 10000 });
    } finally {
      await context.setOffline(false);
      await cleanupE2EData(adminClient);
    }
  });

  test("Sprint 1.5 offline-first PWA: brand/bank logos render crisply, offline cards replace photos/map, zero broken images", async ({
    page,
    context,
  }, testInfo) => {
    await page.goto("/", { waitUntil: "load" });
    await page.waitForFunction(
      () =>
        Boolean("serviceWorker" in navigator && navigator.serviceWorker.controller) &&
        window.sessionStorage.getItem("mzp_sw_warmed_v2") === "1",
      null,
      { timeout: 30000 }
    );

    await context.setOffline(true);

    try {
      await expect(page.getByTestId("offline-status-banner")).toBeVisible();
      await expect(
        page.getByRole("group", { name: "1 of 2" }).getByTestId("hero-slide-offline-card")
      ).toBeVisible();
      await expect(page.getByTestId("map-offline-card")).toBeVisible();

      // Verify Slide 2 also shows offline emblem card without broken images
      await page.getByRole("button", { name: /Go to slide 2/i }).click();
      await expect(
        page.getByRole("group", { name: "2 of 2" }).getByTestId("hero-slide-offline-card")
      ).toBeVisible();

      // Zero broken <img> elements on Home offline & crests loaded
      await expect
        .poll(
          async () => {
            const imgs = await page.evaluate(() =>
              Array.from(document.querySelectorAll("img")).map((img) => ({
                src: img.getAttribute("src") ?? "",
                complete: img.complete,
                naturalWidth: img.naturalWidth,
              }))
            );
            return (
              imgs.length >= 2 &&
              imgs.every((img) => img.complete && img.naturalWidth > 0)
            );
          },
          { message: "Expected all precached images on / to complete cleanly offline" }
        )
        .toBe(true);

      // Navigate offline to /about -> Gallery offline card + zero broken images
      await page.goto("/about", { waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("gallery-offline-card")).toBeVisible();
      if (testInfo.project.name === "desktop-1440") {
        await expect(page.getByTestId("page-hero-offline-card")).toBeVisible();
      }
      await expect
        .poll(
          async () =>
            page.evaluate(() =>
              Array.from(document.querySelectorAll("img"))
                .filter((img) => !img.complete || img.naturalWidth === 0)
                .map((img) => img.getAttribute("src"))
            ),
          { message: "Expected zero broken <img> elements on /about offline" }
        )
        .toEqual([]);

      // Navigate offline to /give -> Bank logos loaded + CopyButton hydrates cleanly
      await page.goto("/give", { waitUntil: "domcontentloaded" });
      await expect
        .poll(
          async () => {
            const imgs = await page.evaluate(() =>
              Array.from(document.querySelectorAll("img")).map((img) => ({
                src: img.getAttribute("src") ?? "",
                complete: img.complete,
                naturalWidth: img.naturalWidth,
              }))
            );
            return (
              imgs.some((i) => i.src.includes("bank-ecobank.webp") && i.naturalWidth > 0) &&
              imgs.some((i) => i.src.includes("bank-jubilee-life.webp") && i.naturalWidth > 0) &&
              imgs.every((i) => i.complete && i.naturalWidth > 0)
            );
          },
          { message: "Expected Ecobank & Jubilee Life logos + crests to render cleanly on /give offline" }
        )
        .toBe(true);

      // Offline form submit guardrails on /contact and /prayer-request
      await page.goto("/contact", { waitUntil: "domcontentloaded" });
      const contactSubmit = page.getByRole("button", {
        name: /Reconnect to internet to submit/i,
      });
      await expect(contactSubmit).toBeVisible();
      await expect(contactSubmit).toBeDisabled();

      await page.goto("/prayer-request", { waitUntil: "domcontentloaded" });
      const prayerSubmit = page.getByRole("button", {
        name: /Reconnect to internet to submit/i,
      });
      await expect(prayerSubmit).toBeVisible();
      await expect(prayerSubmit).toBeDisabled();
    } finally {
      await context.setOffline(false);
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
    test.setTimeout(180000);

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

    const unauthMediaSign = await request.post("/api/admin/presenter/media/sign", {
      data: {
        kind: "announcement_video",
        filename: "clip.mp4",
        contentType: "video/mp4",
        sizeBytes: 1024,
      },
    });
    expect(unauthMediaSign.status()).toBe(401);

    const unauthMediaDel = await request.delete("/api/admin/presenter/media", {
      data: { action: "delete_video" },
    });
    expect(unauthMediaDel.status()).toBe(401);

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
      await expect(adminPage.getByText(/To Insert: 1/)).toBeVisible({ timeout: 15000 });
      await adminPage
        .getByRole("button", { name: /Confirm & Commit Import/i })
        .click();
      await expect(adminPage.getByText(/Import Committed/i)).toBeVisible({ timeout: 25000 });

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
      await expect(adminPage.getByText(/To Update: 1/)).toBeVisible({ timeout: 15000 });
      await adminPage
        .getByRole("button", { name: /Confirm & Commit Import/i })
        .click();
      await expect(adminPage.getByText(/Import Committed/i)).toBeVisible({ timeout: 25000 });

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
      await expect(adminPage.getByText(/To Update: 1/)).toBeVisible({ timeout: 15000 });
      await adminPage
        .getByRole("button", { name: /Confirm & Commit Import/i })
        .click();
      await expect(adminPage.getByText(/Import Committed/i)).toBeVisible({ timeout: 25000 });

      const { data: mergedRow } = await adminClient
        .from("hymns")
        .select("title_en, title_yo")
        .eq("hymn_number", hymnNum)
        .single();
      expect(mergedRow?.title_en).toBe(`${E2E_PREFIX} Blessed Assurance Updated`);
      expect(mergedRow?.title_yo).toBe("Ìdánilójú Tí A Bùkún");

      // Reset live_projection_state to a clean baseline for deterministic testing (restored in finally)
      const { error: resetErr } = await adminClient
        .from("live_projection_state")
        .update({
          mode: "logo",
          active_hymn_number: null,
          language: "en",
          slide_type: "title",
          stanza_index: 0,
          custom_notice: null,
          custom_slides: [],
          active_custom_slide_id: null,
          video_announcement: null,
          qr_overlay: "none",
          font_scale: "normal",
          queue: [],
          revision: (initialProjRow?.revision ?? 0) + 1,
        })
        .eq("id", 1);
      expect(resetErr).toBeNull();

      // 3. Open /project/live and /admin/presenter side by side
      await obsPage.goto("/project/live", { waitUntil: "load" });
      await expect(obsPage).toHaveTitle(
        "Sanctuary Live Projection | RCCG Mount Zion Parish"
      );
      await adminPage.goto("/admin/presenter", { waitUntil: "load" });
      await expect(
        adminPage.getByText("Realtime Broadcast Active")
      ).toBeVisible({ timeout: 15000 });

      // Search & launch hymn #9902 live
      await adminPage.getByLabel("Search hymns for presenter").fill(String(hymnNum));
      await adminPage.getByRole("button", { name: "Live", exact: true }).first().click();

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

      // 4. Sprint 1.5 Presenter Upgrade: Clear Hymn -> Service Slides (draft-isolated + zero hardcoded labels + Arrow stepping) -> Video News + End-of-Service Cleanup
      await adminPage.getByRole("button", { name: "Clear Hymn" }).click();
      await expect(
        obsPage.locator('[data-projection-mode="logo"]')
      ).toBeVisible({ timeout: 10000 });

      // Switch to Service Slides tab and verify draft-isolation
      await adminPage.getByRole("tab", { name: /Service Slides/i }).click();
      await adminPage.getByRole("button", { name: "New Slide" }).click();
      await adminPage.getByRole("button", { name: /Branded Header/i }).click();
      await adminPage.getByLabel(/Headline \(Optional\)/i).fill("PRAISE & WORSHIP SESSION");
      await adminPage.getByLabel(/Top Pill \/ Kicker/i).fill("");
      await adminPage.getByLabel(/Sub-Badge/i).fill("");

      // Must NOT live-broadcast while editing draft
      await adminPage.waitForTimeout(250);
      await expect(
        obsPage.locator('[data-projection-mode="logo"]')
      ).toBeVisible();

      await adminPage.getByRole("button", { name: /Save & Go Live/i }).click();
      const customStage = obsPage.locator('[data-testid="projection-stage"]');
      await expect(customStage).toContainText("PRAISE & WORSHIP SESSION", {
        timeout: 10000,
      });
      await expect(customStage).not.toContainText("SANCTUARY ANNOUNCEMENT");
      await expect(customStage).not.toContainText("NOTICE");

      // Sprint 1.5b: Verify XL -> XXL font scale sync & heading size jump on OBS stage
      await adminPage
        .getByRole("group", { name: "Projection font scale" })
        .getByRole("button", { name: "XL", exact: true })
        .click();
      await expect(customStage).toHaveAttribute("data-font-scale", "xlarge", {
        timeout: 10000,
      });
      const xlHeadingPx = await customStage.locator("h1").evaluate((el) =>
        Number.parseFloat(getComputedStyle(el).fontSize)
      );

      await adminPage
        .getByRole("group", { name: "Projection font scale" })
        .getByRole("button", { name: "XXL", exact: true })
        .click();
      await expect(customStage).toHaveAttribute("data-font-scale", "xxlarge", {
        timeout: 10000,
      });
      const xxlHeadingPx = await customStage.locator("h1").evaluate((el) =>
        Number.parseFloat(getComputedStyle(el).fontSize)
      );
      expect(xxlHeadingPx).toBeGreaterThan(xlHeadingPx);

      // Add a second custom slide and step with ArrowRight / ArrowLeft
      await adminPage.getByRole("button", { name: "New Slide" }).click();
      await adminPage.getByLabel(/Headline \(Optional\)/i).fill("THE PASTORAL CHARGE");
      await adminPage.getByRole("button", { name: "Save Slide", exact: true }).click();
      await adminPage.keyboard.press("ArrowRight");
      await expect(customStage).toContainText("THE PASTORAL CHARGE", {
        timeout: 10000,
      });
      await adminPage.keyboard.press("ArrowLeft");
      await expect(customStage).toContainText("PRAISE & WORSHIP SESSION", {
        timeout: 10000,
      });

      // Sprint 1.5b: Verify 13 Sunday Templates, deduplication, and zero tab/card crowding at 1280px & 1440px
      await adminPage.getByRole("button", { name: "Sunday Templates" }).click();
      await expect(
        adminPage.getByRole("button", { name: /\+ Add All Order Templates\s*13/i })
      ).toBeVisible();
      await adminPage.getByRole("button", { name: /\+ Add All Order Templates/i }).click();
      await expect(adminPage.getByText("14 / 25")).toBeVisible({ timeout: 10000 });

      // Clicking "+ Add All Order Templates" again deduplicates cleanly
      await adminPage.getByRole("button", { name: "Sunday Templates" }).click();
      await adminPage.getByRole("button", { name: /\+ Add All Order Templates/i }).click();
      await expect(adminPage.getByText("14 / 25")).toBeVisible({ timeout: 5000 });

      for (const width of [1280, 1440]) {
        await adminPage.setViewportSize({ width, height: 800 });
        await adminPage.evaluate(
          () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
        );
        const layoutCheck = await adminPage.evaluate(() => {
          const tabs = Array.from(
            document.querySelectorAll('[role="tablist"] [role="tab"]')
          );
          const tabMetrics = tabs.map((tab) => {
            const labelSpan = tab.querySelector("span");
            return {
              text: tab.textContent?.trim() ?? "",
              tabOverflow: tab.scrollWidth > tab.clientWidth + 1,
              labelTruncated: labelSpan
                ? labelSpan.scrollWidth > labelSpan.clientWidth + 1
                : false,
            };
          });
          const firstCard = document.querySelector('[data-testid="service-slide-card"]');
          const thumb = firstCard?.querySelector('[data-testid="service-slide-thumb"]');
          const actions = firstCard?.querySelector('[data-testid="service-slide-actions"]');
          const thumbRect = thumb?.getBoundingClientRect();
          const actionsRect = actions?.getBoundingClientRect();
          return {
            tabMetrics,
            cardRowsClean:
              Boolean(thumbRect && actionsRect) &&
              (thumbRect?.bottom ?? 0) <= (actionsRect?.top ?? 0) + 1,
          };
        });

        expect(layoutCheck.tabMetrics).toHaveLength(3);
        for (const tm of layoutCheck.tabMetrics) {
          expect(tm.tabOverflow).toBe(false);
          expect(tm.labelTruncated).toBe(false);
        }
        expect(layoutCheck.cardRowsClean).toBe(true);
      }
      await adminPage.setViewportSize({ width: 1440, height: 900 });

      // Sprint 1.5b: Permanent 9-slide Church Anthem (preview-before-broadcast, Chant styling, stepping, /api/projection/active)
      await adminPage.getByRole("button", { name: "Church Anthem" }).click();
      await expect(adminPage.getByTestId("church-anthem-panel")).toBeVisible();
      // Opening panel locally MUST NOT overwrite active OBS slide
      await expect(customStage).toContainText("PRAISE & WORSHIP SESSION");

      await adminPage
        .getByTestId("church-anthem-panel")
        .getByRole("button", { name: "Go Live (Slide 1)" })
        .click();
      await expect(customStage).toHaveAttribute(
        "data-projection-slide-type",
        "anthem",
        { timeout: 10000 }
      );
      await expect(customStage).toContainText("WE ARE REDEEMITES", {
        timeout: 10000,
      });
      await expect(customStage).toContainText("VERSE 1");

      // Public /api/projection/active must return null while anthem is live
      await expect
        .poll(
          async () => {
            const res = await request.get("/api/projection/active");
            return {
              status: res.status(),
              body: await res.json().catch(() => null),
            };
          },
          { timeout: 10000 }
        )
        .toEqual({ status: 200, body: { active: null } });

      // Step directly to Slide 8 (CHANT 3) & ArrowRight -> Slide 9 (FINALE), ArrowLeft -> Slide 8
      await adminPage.getByTestId("church-anthem-slide-8").click();
      await expect(customStage).toContainText(
        "HAND IN HAND TOGETHER WE WILL WALK",
        { timeout: 10000 }
      );
      await expect(customStage).toContainText("CHANT");
      await expect(customStage).toContainText("RESPONSE");

      await adminPage.keyboard.press("ArrowRight");
      await expect(customStage).toContainText("WE ARE HEIRS OF THE FATHER,", {
        timeout: 10000,
      });
      await expect(customStage).toContainText("FINALE");

      await adminPage.keyboard.press("ArrowLeft");
      await expect(customStage).toContainText(
        "HAND IN HAND TOGETHER WE WILL WALK",
        { timeout: 10000 }
      );

      // Lower-third compact Chant rendering on Slide 8 at XXL must not clip vertically
      await adminPage.keyboard.press("m");
      await expect(
        obsPage.locator('[data-projection-mode="lower_third"]')
      ).toBeVisible({ timeout: 10000 });
      await expect(customStage).toContainText("CHANT:");
      await expect(customStage).toContainText("RESPONSE:");
      await expect
        .poll(
          async () =>
            obsPage.evaluate(() => {
              const bar = document.querySelector('[data-projection-mode="lower_third"]');
              const content = bar?.querySelector('div[style*="font-size"]');
              const viewport = content?.parentElement;
              if (!content || !viewport) return true;
              return content.scrollHeight > viewport.clientHeight + 2;
            }),
          {
            message: "Expected Slide 8 lower-third Chant & Response to fit without vertical clipping",
            timeout: 5000,
          }
        )
        .toBe(false);
      await adminPage.keyboard.press("m");

      // Switch to Video News tab, upload small video via real signed URL, test Go Live, preview mute, onEnded standby & End Service cleanup
      await adminPage.getByRole("tab", { name: /Video News/i }).click();
      await adminPage.getByLabel(/Announcement Title/i).fill(`${E2E_PREFIX} Sunday Promo`);
      await adminPage.locator("#video-file-input").setInputFiles({
        name: "e2e-promo.webm",
        mimeType: "video/webm",
        buffer: Buffer.from("GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZw==", "base64"),
      });

      await expect(
        adminPage.getByTestId("end-of-service-cleanup-banner")
      ).toBeVisible({ timeout: 20000 });

      const goLiveVideoPatchPromise = adminPage.waitForResponse(async (res) => {
        if (
          !res.url().includes("/api/admin/presenter/state") ||
          res.request().method() !== "PATCH" ||
          !res.ok()
        ) {
          return false;
        }
        const json = (await res.json().catch(() => null)) as {
          state?: { slide_type?: string };
        } | null;
        return json?.state?.slide_type === "video";
      });
      await adminPage.getByRole("button", { name: "Go Live with Video" }).click();
      await expect(
        obsPage.locator('[data-projection-slide-type="video"] video')
      ).toBeVisible({ timeout: 10000 });
      await goLiveVideoPatchPromise;

      // Live Preview Mirror <video> MUST stay strictly muted
      const previewVideoMuted = await adminPage.evaluate(() => {
        const previewStage = document.querySelector('[data-testid="projection-stage"]');
        const vid = previewStage?.querySelector("video");
        return vid ? vid.muted : null;
      });
      expect(previewVideoMuted).toBe(true);

      // Video ended on OBS transitions cleanly back to Mount Zion Logo standby
      await obsPage.locator('[data-projection-slide-type="video"] video').dispatchEvent("ended");
      await expect(
        obsPage.locator('[data-projection-mode="logo"][data-video-ended="true"]')
      ).toBeVisible({ timeout: 10000 });

      // Admin Dashboard displays storage reminder badge
      const dashPage = await adminContext.newPage();
      await dashPage.goto("/admin", { waitUntil: "load" });
      await expect(
        dashPage.getByTestId("dashboard-video-cleanup-reminder")
      ).toBeVisible();
      await dashPage.close();

      // End Service & Clear Media deletes storage file and resets OBS to Logo
      await adminPage.getByRole("button", { name: "End Service & Clear Media" }).first().click();
      await adminPage.getByRole("button", { name: "Confirm End Service" }).click();
      await expect(
        adminPage.getByTestId("end-of-service-cleanup-banner")
      ).toBeHidden({ timeout: 15000 });
      await expect(
        obsPage.locator('[data-projection-mode="logo"]')
      ).toBeVisible({ timeout: 10000 });

      // Church Anthem remains available & unaffected after End Service cleanup
      await adminPage.getByRole("tab", { name: /Service Slides/i }).click();
      await adminPage.getByRole("button", { name: /Church Anthem/i }).click();
      await adminPage
        .getByTestId("church-anthem-panel")
        .getByRole("button", { name: "Go Live (Slide 1)" })
        .click();
      await expect(customStage).toHaveAttribute(
        "data-projection-slide-type",
        "anthem",
        { timeout: 10000 }
      );
      await expect(customStage).toContainText("WE ARE REDEEMITES", {
        timeout: 10000,
      });

      // Sprint 1.5c: Portrait (3:4) flyer projects uncropped (contain + ambient_blur) on /project/live & preview, toggles cleanly to cover
      await adminPage.getByRole("button", { name: "New Slide" }).click();
      await adminPage.getByRole("button", { name: /Image Only/i }).click();
      await adminPage.locator("#slide-bg-upload").setInputFiles({
        name: "e2e-portrait-flyer.png",
        mimeType: "image/png",
        buffer: createPortraitPngBuffer(60, 80),
      });
      await expect(
        adminPage.locator('img[alt="Slide background preview"]')
      ).toBeVisible({ timeout: 20000 });

      const fitGroup = adminPage.getByRole("group", {
        name: "Slide image fit",
      });
      const fitContainBtn = fitGroup.getByRole("button", {
        name: /Fit Full Flyer \(No Crop\)/i,
      });
      const fitCoverBtn = fitGroup.getByRole("button", {
        name: /Fill 16:9 Screen \(Crop\)/i,
      });
      const backdropGroup = adminPage.getByRole("group", {
        name: "Side margin backdrop",
      });
      const backdropBlurBtn = backdropGroup.getByRole("button", {
        name: /Ambient Blur/i,
      });

      await expect(fitContainBtn).toHaveAttribute("aria-pressed", "true");
      await expect(backdropBlurBtn).toHaveAttribute("aria-pressed", "true");

      await adminPage.getByRole("button", { name: /Save & Go Live/i }).click();

      await expect(customStage).toHaveAttribute(
        "data-projection-image-fit",
        "contain",
        { timeout: 10000 }
      );
      await expect(customStage).toHaveAttribute(
        "data-projection-image-backdrop",
        "ambient_blur"
      );

      const obsFlyerImg = obsPage.getByTestId("projection-slide-image");
      await expect(obsFlyerImg).toBeVisible({ timeout: 10000 });
      await expect
        .poll(
          async () =>
            obsFlyerImg.evaluate((el) => {
              const img = el as HTMLImageElement;
              const rect = img.getBoundingClientRect();
              const style = getComputedStyle(img);
              return {
                complete: img.complete,
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
                objectFit: style.objectFit,
                top: Math.round(rect.top),
                bottom: Math.round(rect.bottom),
                height: Math.round(rect.height),
                viewportHeight: window.innerHeight,
              };
            }),
          { timeout: 10000 }
        )
        .toMatchObject({
          complete: true,
          naturalWidth: 60,
          naturalHeight: 80,
          objectFit: "contain",
        });

      const obsFlyerRect = await obsFlyerImg.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return {
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
          vw: window.innerWidth,
          vh: window.innerHeight,
        };
      });
      expect(obsFlyerRect.top).toBeGreaterThanOrEqual(0);
      expect(obsFlyerRect.bottom).toBeLessThanOrEqual(obsFlyerRect.vh + 1);
      expect(obsFlyerRect.left).toBeGreaterThanOrEqual(0);
      expect(obsFlyerRect.right).toBeLessThanOrEqual(obsFlyerRect.vw + 1);

      const obsBackdrop = obsPage.getByTestId("projection-slide-backdrop");
      await expect(obsBackdrop).toBeVisible();
      const obsBackdropStyle = await obsBackdrop.evaluate((el) => {
        const s = getComputedStyle(el);
        return { objectFit: s.objectFit, filter: s.filter };
      });
      expect(obsBackdropStyle.objectFit).toBe("cover");
      expect(obsBackdropStyle.filter).toContain("blur(");

      // Admin Live Preview Mirror & deck card thumbnail match contain mode
      const adminPreviewStage = adminPage.getByTestId("projection-stage");
      await expect(adminPreviewStage).toHaveAttribute(
        "data-projection-image-fit",
        "contain"
      );
      const previewImgFit = await adminPreviewStage
        .getByTestId("projection-slide-image")
        .evaluate((el) => getComputedStyle(el).objectFit);
      expect(previewImgFit).toBe("contain");

      const flyerCard = adminPage.getByTestId("service-slide-card").last();
      const thumbImgFit = await flyerCard
        .locator('[data-testid="service-slide-thumb"] img')
        .evaluate((el) => getComputedStyle(el).objectFit);
      expect(thumbImgFit).toBe("contain");

      // Toggle flyer slide to Fill 16:9 Screen (Crop) -> cover without backdrop
      await flyerCard.getByRole("button", { name: /^Edit /i }).click();
      await fitCoverBtn.click();
      await expect(fitCoverBtn).toHaveAttribute("aria-pressed", "true");
      await expect(backdropGroup).toBeHidden();
      await adminPage.getByRole("button", { name: /Save & Go Live/i }).click();

      await expect(customStage).toHaveAttribute(
        "data-projection-image-fit",
        "cover",
        { timeout: 10000 }
      );
      await expect(
        obsPage.getByTestId("projection-slide-backdrop")
      ).toHaveCount(0);
      const coverImgFit = await obsFlyerImg.evaluate(
        (el) => getComputedStyle(el).objectFit
      );
      expect(coverImgFit).toBe("cover");

      // Delete flyer slide so orphan storage cleanup removes the test PNG
      await flyerCard.getByRole("button", { name: /^Delete /i }).click();
      await expect(adminPage.getByText("14 / 25")).toBeVisible({
        timeout: 10000,
      });
    } finally {
      await adminContext.close();
      await obsContext.close();
      const { data: leftoverVideos } = await adminClient.storage
        .from("projection-media")
        .list("videos", { limit: 100 });
      const videoPaths = (leftoverVideos ?? [])
        .filter((f) => f.name && f.name !== ".emptyFolderPlaceholder")
        .map((f) => `videos/${f.name}`);
      if (videoPaths.length > 0) {
        await adminClient.storage.from("projection-media").remove(videoPaths);
      }
      const { data: leftoverSlides } = await adminClient.storage
        .from("projection-media")
        .list("slides", { limit: 100 });
      const flyerPaths = (leftoverSlides ?? [])
        .filter((f) => f.name && f.name.includes("e2e-portrait-flyer"))
        .map((f) => `slides/${f.name}`);
      if (flyerPaths.length > 0) {
        await adminClient.storage.from("projection-media").remove(flyerPaths);
      }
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
            custom_slides: initialProjRow.custom_slides,
            active_custom_slide_id: initialProjRow.active_custom_slide_id,
            video_announcement: initialProjRow.video_announcement,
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
