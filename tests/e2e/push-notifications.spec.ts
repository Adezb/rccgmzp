import { expect, test } from "@playwright/test";
import {
  cleanupE2EData,
  createTestSupabaseClients,
  E2E_PREFIX,
  loadLocalEnv,
} from "../helpers/load-env";

test.describe("Sprint 2B: OneSignal Web Push Isolation, Headers & Admin Console", () => {
  test("OneSignal subdirectory worker serves merged CSP + Service-Worker-Allowed headers, and root SW excludes /push/", async ({
    request,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440",
      "Run static worker header assertions once on desktop-1440"
    );

    const workerRes = await request.get("/push/onesignal/OneSignalSDKWorker.js");
    expect(workerRes.status()).toBe(200);

    const headers = workerRes.headers();
    expect(headers["content-type"]).toContain("application/javascript");
    expect(headers["cache-control"]).toContain("no-store");
    expect(headers["service-worker-allowed"]).toBe("/push/onesignal/");

    const csp = headers["content-security-policy"] ?? "";
    expect(csp).toMatch(/script-src[^;]*https:\/\/cdn\.onesignal\.com/);
    expect(csp).toMatch(/worker-src[^;]*https:\/\/cdn\.onesignal\.com/);
    expect(csp).toContain("frame-ancestors 'none'");

    const workerBody = await workerRes.text();
    expect(workerBody).toContain(
      "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js"
    );

    const rootSwRes = await request.get("/sw.js");
    expect(rootSwRes.status()).toBe(200);
    const rootSwBody = await rootSwRes.text();
    expect(rootSwBody).toContain('pathname === "/push"');
    expect(rootSwBody).toContain('pathname.startsWith("/push/")');
  });

  test("Zero OneSignal SDK scripts on /project/live & /admin/login, and clean public experience on desktop & 360px mobile", async ({
    page,
  }, testInfo) => {
    loadLocalEnv();
    const rawAppId = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID?.trim() ?? "";
    const isOneSignalConfigured =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        rawAppId
      );

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    for (const isolatedPath of ["/project/live", "/admin/login"]) {
      await page.goto(isolatedPath, { waitUntil: "load" });
      const oneSignalScripts = await page
        .locator('script[src*="cdn.onesignal.com"]')
        .count();
      expect(oneSignalScripts).toBe(0);
    }

    for (const publicPath of ["/sermons", "/events"]) {
      await page.goto(publicPath, { waitUntil: "load" });

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasHorizontalOverflow).toBe(false);

      if (!isOneSignalConfigured && testInfo.project.name === "desktop-1440") {
        await expect(
          page.getByRole("button", { name: /Parish Alerts/i })
        ).toHaveCount(0);
        await expect(
          page.locator('aside[aria-label="Parish notifications opt-in"]')
        ).toHaveCount(0);
      }
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("Authenticated admin /admin/notifications console, presets, history & publish notify guards", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440",
      "Run authenticated admin notification smoke once on desktop-1440"
    );

    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tempEmail = `e2e-push-admin-${runTag}@rccgmzp.test`;
    const tempPassword = `E2e-Push-${runTag}!9z`;
    let createdUserId: string | null = null;

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    try {
      const { data: userData, error: createUserError } =
        await adminClient.auth.admin.createUser({
          email: tempEmail,
          password: tempPassword,
          email_confirm: true,
        });
      if (createUserError || !userData.user) {
        throw createUserError ?? new Error("Failed to create temp admin user");
      }
      createdUserId = userData.user.id;

      const { error: profileError } = await adminClient
        .from("admin_profiles")
        .insert({
          id: createdUserId,
          email: tempEmail,
          full_name: `${E2E_PREFIX} Push Admin`,
          role: "editor",
          is_active: true,
        });
      if (profileError) throw profileError;

      await page.goto("/admin/login", { waitUntil: "load" });
      await page.getByLabel("Email address").fill(tempEmail);
      await page.getByRole("textbox", { name: "Password" }).fill(tempPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 });

      await expect(
        page.getByRole("link", { name: "Open Push Alerts" })
      ).toBeVisible();

      await page.goto("/admin/notifications", { waitUntil: "load" });
      await expect(
        page.getByRole("heading", { name: "Push Notifications" })
      ).toBeVisible();

      // Admin pages must never load the public OneSignal Web SDK script
      const adminSdkCount = await page
        .locator('script[src*="cdn.onesignal.com"]')
        .count();
      expect(adminSdkCount).toBe(0);

      // Quick preset populates title & body with live counter updates
      await page
        .getByRole("button", { name: "Sunday Service Reminder" })
        .click();
      await expect(page.getByLabel(/Notification Title/i)).toHaveValue(
        "Sunday Worship at Mount Zion Parish"
      );
      await expect(page.getByText(/35 \/ 65/)).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Recent Send History" })
      ).toBeVisible();

      // Verify SermonForm opt-in checkbox starts unchecked and disables when draft
      await page.goto("/admin/sermons/new", { waitUntil: "load" });
      const sermonNotifyCheckbox = page.locator("#sermon-notify-subscribers");
      await expect(sermonNotifyCheckbox).not.toBeChecked();
      await page.locator("#sermon-published").uncheck();
      await expect(sermonNotifyCheckbox).toBeDisabled();

      // Verify EventForm opt-in checkbox starts unchecked and disables when draft
      await page.goto("/admin/events/new", { waitUntil: "load" });
      const eventNotifyCheckbox = page.locator("#event-notify-subscribers");
      await expect(eventNotifyCheckbox).not.toBeChecked();
      await page.locator("#event-published").uncheck();
      await expect(eventNotifyCheckbox).toBeDisabled();

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await cleanupE2EData(adminClient);
      if (createdUserId) {
        await adminClient
          .from("admin_profiles")
          .delete()
          .eq("id", createdUserId);
        await adminClient.auth.admin.deleteUser(createdUserId);
      }
    }
  });
});
