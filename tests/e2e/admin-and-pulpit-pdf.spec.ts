import fs from "node:fs";
import { expect, test } from "@playwright/test";
import {
  cleanupE2EData,
  createTestSupabaseClients,
  E2E_PREFIX,
} from "../helpers/load-env";

test.describe("Admin auth guards, testimony moderation, Pulpit PDF & inbox", () => {
  test("Unauthenticated requests to protected /admin routes redirect to /admin/login", async ({
    page,
  }) => {
    for (const protectedRoute of [
      "/admin",
      "/admin/testimonies",
      "/admin/inbox",
    ]) {
      await page.goto(protectedRoute, { waitUntil: "load" });
      await expect(page).toHaveURL(/\/admin\/login/);
    }
  });

  test("Authenticated admin signs in, exports A4 Pulpit PDF for service-only item, marks read & signs out", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440",
      "Run authenticated admin write smoke once on desktop-1440"
    );

    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tempEmail = `e2e-admin-${runTag}@rccgmzp.test`;
    const tempPassword = `E2e-Mzp-${runTag}!9a`;
    const seededTitle = `${E2E_PREFIX} Service-Only Pulpit Sheet ${runTag}`;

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
          full_name: `${E2E_PREFIX} Temp Admin`,
          role: "editor",
          is_active: true,
        });
      if (profileError) throw profileError;

      const { error: seedError } = await adminClient.from("testimonies").insert({
        author_name: `${E2E_PREFIX} Hidden Pulpit Testifier`,
        author_email: "pulpit-private@example.com",
        author_phone: "+2348011223344",
        category: "Deliverance",
        title: seededTitle,
        body: `${E2E_PREFIX} Approved solely for Sunday service reading; must generate cleanly inside client PDF.`,
        is_anonymous: true,
        consent_read_in_service: true,
        consent_publish_online: false,
        status: "approved",
        is_read_in_service: false,
      });
      if (seedError) throw seedError;

      // Sign in at /admin/login
      await page.goto("/admin/login", { waitUntil: "load" });
      await page.getByLabel("Email address").fill(tempEmail);
      await page.getByRole("textbox", { name: "Password" }).fill(tempPassword);
      await page.getByRole("button", { name: "Sign in" }).click();

      await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 });
      await expect(
        page.getByRole("heading", { name: "Admin Dashboard" })
      ).toBeVisible();

      // Open /admin/testimonies & inspect seeded service-only row
      await page.goto("/admin/testimonies", { waitUntil: "load" });
      const seededCard = page
        .locator(".mzp-card")
        .filter({ hasText: seededTitle })
        .first();
      await expect(seededCard).toBeVisible();
      await expect(seededCard).toContainText("Service Only — Private Online");

      // Download client-side A4 Pulpit PDF via @react-pdf/renderer
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 25000 }),
        page
          .getByRole("button", { name: /Download Unread Pulpit PDF/i })
          .click(),
      ]);

      expect(download.suggestedFilename()).toMatch(
        /^rccg-mzp-pulpit-testimonies-\d{4}-\d{2}-\d{2}\.pdf$/
      );
      const pdfFilePath = await download.path();
      expect(pdfFilePath).toBeTruthy();
      if (pdfFilePath) {
        const headerBytes = fs.readFileSync(pdfFilePath).subarray(0, 5);
        expect(headerBytes.toString("ascii")).toBe("%PDF-");
      }

      // Select seeded row & batch Mark Read in Service
      await seededCard.getByLabel("Select for Pulpit").check();
      await page
        .getByRole("button", { name: /Mark Read in Service \(1\)/i })
        .click();
      await expect(seededCard).toContainText("Read in Service", {
        timeout: 10000,
      });

      // Open /admin/inbox & switch between tabs
      await page.goto("/admin/inbox", { waitUntil: "load" });
      await expect(
        page.getByRole("heading", { name: "Confidential Pastoral Inbox" })
      ).toBeVisible();
      await page.getByRole("tab", { name: /Contact Messages/i }).click();
      await expect(
        page.getByRole("tabpanel", { name: /Contact Messages/i })
      ).toBeVisible();

      // Sign out cleanly
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page).toHaveURL(/\/admin\/login/, { timeout: 10000 });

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
