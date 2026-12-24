import { expect, test, type Page } from "@playwright/test";

function trackRuntimeErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err));
  });

  return { consoleErrors, pageErrors };
}

async function assertSemanticLayoutAndNoOverflow(page: Page) {
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("header")).toBeVisible();
  await expect(page.locator("main")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();

  const noOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth
  );
  expect(noOverflow).toBe(true);
}

test.describe("Core public journeys, accessibility & UI regression checks", () => {
  test("Home (/): Option B logo, crisp Hero Split Cards, carousel nav, service schedule, and mobile drawer", async ({
    page,
  }, testInfo) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    const response = await page.goto("/", { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);
    await assertSemanticLayoutAndNoOverflow(page);

    // Option B header icon check
    const headerImgLoaded = await page.evaluate(() => {
      const img = document.querySelector('header a[href="/"] img');
      return (
        img instanceof HTMLImageElement &&
        img.complete &&
        img.naturalWidth > 0 &&
        img.src.includes("rccg-site-icon")
      );
    });
    expect(headerImgLoaded).toBe(true);

    // Slide 1 photography & manual-only carousel controls (no Pause/Play autoplay toggle)
    const heroCarousel = page.locator('section[aria-label="Parish Highlights"]');
    await expect(
      heroCarousel.getByRole("button", { name: /pause|play|automatic slide/i })
    ).toHaveCount(0);

    const slide1Loaded = await page.evaluate(() => {
      const img = document.querySelector(
        'article[aria-label="1 of 2"] figure img'
      );
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    });
    expect(slide1Loaded).toBe(true);

    await page.locator('button[aria-label="Next slide"]:visible').click();
    await page.waitForFunction(() => {
      const slide2 = document.querySelector('article[aria-label="2 of 2"]');
      const slide1 = document.querySelector('article[aria-label="1 of 2"]');
      const img = slide2?.querySelector("figure img");
      return (
        slide2 !== null &&
        slide1 === null &&
        getComputedStyle(slide2).opacity === "1" &&
        img instanceof HTMLImageElement &&
        img.complete &&
        img.naturalWidth > 0
      );
    });
    await expect(
      page.locator('button[aria-label^="Go to slide 2"]')
    ).toHaveAttribute("aria-current", "true");

    await page.locator('button[aria-label="Previous slide"]:visible').click();
    await page.waitForFunction(() => {
      const slide1 = document.querySelector('article[aria-label="1 of 2"]');
      const slide2 = document.querySelector('article[aria-label="2 of 2"]');
      const img = slide1?.querySelector("figure img");
      return (
        slide1 !== null &&
        slide2 === null &&
        getComputedStyle(slide1).opacity === "1" &&
        img instanceof HTMLImageElement &&
        img.complete &&
        img.naturalWidth > 0
      );
    });
    await expect(
      page.locator('button[aria-label^="Go to slide 1"]')
    ).toHaveAttribute("aria-current", "true");

    // Clickable slide indicator dots
    await page.locator('button[aria-label^="Go to slide 2"]').click();
    await page.waitForFunction(() => {
      const slide2 = document.querySelector('article[aria-label="2 of 2"]');
      const slide1 = document.querySelector('article[aria-label="1 of 2"]');
      return (
        slide2 !== null &&
        slide1 === null &&
        getComputedStyle(slide2).opacity === "1"
      );
    });
    await expect(
      page.locator('button[aria-label^="Go to slide 2"]')
    ).toHaveAttribute("aria-current", "true");

    await page.locator('button[aria-label^="Go to slide 1"]').click();
    await page.waitForFunction(() => {
      const slide1 = document.querySelector('article[aria-label="1 of 2"]');
      const slide2 = document.querySelector('article[aria-label="2 of 2"]');
      return (
        slide1 !== null &&
        slide2 === null &&
        getComputedStyle(slide1).opacity === "1"
      );
    });
    await expect(
      page.locator('button[aria-label^="Go to slide 1"]')
    ).toHaveAttribute("aria-current", "true");

    // Keyboard ArrowRight / ArrowLeft navigation & exiting-slide focus recovery
    await heroCarousel.getByRole("link", { name: "Plan Your Visit" }).focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => {
      const slide2 = document.querySelector('article[aria-label="2 of 2"]');
      const slide1 = document.querySelector('article[aria-label="1 of 2"]');
      return (
        slide2 !== null &&
        slide1 === null &&
        getComputedStyle(slide2).opacity === "1"
      );
    });
    const dot2 = page.locator('button[aria-label^="Go to slide 2"]');
    await expect(dot2).toHaveAttribute("aria-current", "true");
    await expect(dot2).toBeFocused();

    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(() => {
      const slide1 = document.querySelector('article[aria-label="1 of 2"]');
      const slide2 = document.querySelector('article[aria-label="2 of 2"]');
      return (
        slide1 !== null &&
        slide2 === null &&
        getComputedStyle(slide1).opacity === "1"
      );
    });
    await expect(
      page.locator('button[aria-label^="Go to slide 1"]')
    ).toHaveAttribute("aria-current", "true");

    // Locked service schedule accuracy
    const scheduleSection = page.locator("#worship-schedule");
    await expect(scheduleSection).toContainText("7:30 AM");
    await expect(scheduleSection).toContainText("9:45 AM");
    await expect(scheduleSection).toContainText("Dove TV");
    await expect(scheduleSection).toContainText("Wisdom Class");
    await expect(scheduleSection).toContainText("Daddy G.O");

    // Footer Option B logo & attribution
    const footer = page.getByRole("contentinfo");
    await footer.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const img = document.querySelector('footer img[src*="rccg-site-icon"]');
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    });
    await expect(footer).toContainText(
      "© 2026 RCCG Mount Zion Parish | Powered by Cek Top Ventures Ltd."
    );

    // Mobile drawer consecutive open/close cycles at 360px
    if (testInfo.project.name === "mobile-360") {
      await page.evaluate(() => window.scrollTo(0, 0));
      const openBtn = page.locator('button[aria-label="Open menu"]');

      // Cycle 1: Close button
      await openBtn.click();
      await page.waitForFunction(() => {
        const d = document.getElementById("mobile-nav-drawer");
        return d instanceof HTMLDialogElement && d.open;
      });
      await page.waitForTimeout(450);
      await page
        .locator('#mobile-nav-drawer button[aria-label="Close menu"]')
        .click();
      await page.waitForFunction(() => {
        const d = document.getElementById("mobile-nav-drawer");
        return d instanceof HTMLDialogElement && !d.open;
      });

      // Cycle 2: Escape key
      await openBtn.click();
      await page.waitForFunction(() => {
        const d = document.getElementById("mobile-nav-drawer");
        return d instanceof HTMLDialogElement && d.open;
      });
      await page.waitForTimeout(450);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => {
        const d = document.getElementById("mobile-nav-drawer");
        return d instanceof HTMLDialogElement && !d.open;
      });
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("About, Departments (all 11 names), and Giving bank copy + toast flow", async ({
    page,
    context,
  }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    // /about
    await page.goto("/about", { waitUntil: "networkidle" });
    await assertSemanticLayoutAndNoOverflow(page);
    await expect(page.getByText("RCCG Vision & Mission")).toBeVisible();
    await expect(page.getByText("H.I.G.H.E.R. Core Values")).toBeVisible();

    // /departments (11 locked-in names + 3-step guide)
    await page.goto("/departments", { waitUntil: "networkidle" });
    await assertSemanticLayoutAndNoOverflow(page);
    const expectedDepartments = [
      "Choir",
      "Youth Ministry",
      "Children's Church",
      "Prayer Warriors",
      "Women Fellowship",
      "Men Fellowship",
      "Evangelism",
      "Technical/Media Team",
      "Ushering",
      "Workers In Training",
      "Welfare Department",
    ];
    for (const deptName of expectedDepartments) {
      await expect(
        page.getByRole("heading", { name: deptName, exact: true })
      ).toBeVisible();
    }
    await expect(page.getByText(/3-Step Guide/i)).toBeVisible();

    // /give (exact bank details + 1-click copy + toast confirmation)
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/give", { waitUntil: "networkidle" });
    await assertSemanticLayoutAndNoOverflow(page);
    await expect(page.locator("main")).toContainText("RCCG MOUNT ZION PARISH");
    await expect(page.locator("main")).toContainText("Ecobank");
    await expect(page.locator("main")).toContainText("4432026642");
    await expect(page.locator("main")).toContainText(
      "Jubilee-Life Mortgage Bank Plc"
    );
    await expect(page.locator("main")).toContainText("0001279272");

    await page
      .getByRole("button", { name: /Copy Account Number for Ecobank/i })
      .click();
    await expect(page.getByText("Ecobank account number copied")).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("All remaining public routes & /admin/login load cleanly with 0 errors and valid titles", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    for (const route of [
      "/sermons",
      "/events",
      "/testimonies",
      "/prayer-request",
      "/contact",
    ]) {
      const res = await page.goto(route, { waitUntil: "networkidle" });
      expect(res?.status()).toBe(200);
      await assertSemanticLayoutAndNoOverflow(page);
    }

    const loginRes = await page.goto("/admin/login", {
      waitUntil: "networkidle",
    });
    expect(loginRes?.status()).toBe(200);
    expect(await page.title()).toBe(
      "Parish Admin Sign In | RCCG Mount Zion Parish"
    );
    await expect(page.locator("h1")).toHaveCount(1);
    const loginNoOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(loginNoOverflow).toBe(true);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
