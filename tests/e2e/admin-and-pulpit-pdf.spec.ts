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

  test("Full Audio Testimony lifecycle: upload, admin moderation playback, summary nudge, approve, public playback & 1-click Delete Audio", async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    test.skip(
      testInfo.project.name !== "desktop-1440",
      "Run full audio lifecycle smoke once on desktop-1440"
    );

    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tempEmail = `e2e-audio-admin-${runTag}@rccgmzp.test`;
    const tempPassword = `E2e-Aud-${runTag}!9z`;
    const audioTitle = `${E2E_PREFIX} Audio Praise ${runTag}`;
    const summaryText = `${E2E_PREFIX} God healed our household and gave peace.`;
    const privateAudioTitle = `${E2E_PREFIX} Pastoral Only Nudge ${runTag}`;
    const privateAudioPath = "audio/99999999-9999-4999-8999-999999999901.wav";

    // Build a valid ~1.2s mono 8 kHz 16-bit PCM WAV buffer in memory
    const sampleRate = 8000;
    const sampleCount = Math.floor(sampleRate * 1.2);
    const dataSize = sampleCount * 2;
    const wavBuffer = Buffer.alloc(44 + dataSize);
    wavBuffer.write("RIFF", 0);
    wavBuffer.writeUInt32LE(36 + dataSize, 4);
    wavBuffer.write("WAVE", 8);
    wavBuffer.write("fmt ", 12);
    wavBuffer.writeUInt32LE(16, 16);
    wavBuffer.writeUInt16LE(1, 20);
    wavBuffer.writeUInt16LE(1, 22);
    wavBuffer.writeUInt32LE(sampleRate, 24);
    wavBuffer.writeUInt32LE(sampleRate * 2, 28);
    wavBuffer.writeUInt16LE(2, 32);
    wavBuffer.writeUInt16LE(16, 34);
    wavBuffer.write("data", 36);
    wavBuffer.writeUInt32LE(dataSize, 40);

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
        throw createUserError ?? new Error("Failed to create temp audio admin");
      }
      createdUserId = userData.user.id;

      const { error: profileError } = await adminClient
        .from("admin_profiles")
        .insert({
          id: createdUserId,
          email: tempEmail,
          full_name: `${E2E_PREFIX} Temp Audio Admin`,
          role: "editor",
          is_active: true,
        });
      if (profileError) throw profileError;

      // Seed a pastoral-only audio row with no text/summary to verify amber nudge & NO_TEXT_REMAINING modal
      await adminClient.storage
        .from("testimony-audio")
        .upload(privateAudioPath, wavBuffer, {
          contentType: "audio/wav",
          upsert: true,
        });
      const { error: seedPrivErr } = await adminClient
        .from("testimonies")
        .insert({
          author_name: `${E2E_PREFIX} Private Voice Member`,
          category: "Healing",
          title: privateAudioTitle,
          body: null,
          submission_type: "audio",
          audio_storage_path: privateAudioPath,
          audio_mime_type: "audio/wav",
          audio_duration_seconds: 1,
          audio_size_bytes: wavBuffer.length,
          audio_public_consent: false,
          pulpit_summary: null,
          is_anonymous: false,
          consent_read_in_service: true,
          consent_publish_online: true,
          status: "pending",
          is_read_in_service: false,
        });
      if (seedPrivErr) throw seedPrivErr;

      // 1. Public /testimonies: upload WAV file in Voice Note mode & submit with public voice consent
      await page.goto("/testimonies", { waitUntil: "networkidle" });
      const form = page.locator("#share-testimony form");
      await form
        .getByRole("tab", { name: /Record \/ Upload Voice Note/i })
        .click();
      await form.getByLabel(/Your Full Name/i).fill(`${E2E_PREFIX} Voice Sender`);
      await form.getByLabel(/Testimony Category/i).selectOption("Thanksgiving");
      await form.getByLabel(/Testimony Headline/i).fill(audioTitle);
      await form
        .locator('input[type="file"]')
        .setInputFiles({
          name: "praise-note.wav",
          mimeType: "audio/wav",
          buffer: wavBuffer,
        });
      await expect(form.getByText("Uploaded File")).toBeVisible({
        timeout: 10000,
      });
      await form
        .getByLabel(/Allow my voice recording to be played publicly/i)
        .check();

      await form.getByRole("button", { name: "Submit Testimony" }).click();
      await expect(
        form.locator('[role="status"]').last()
      ).toContainText("Praise the Lord", { timeout: 20000 });

      // 2. Capture DB storage path to verify cleanup & zero public path leakage
      const { data: uploadedRow } = await adminClient
        .from("testimonies")
        .select("id, audio_storage_path")
        .eq("title", audioTitle)
        .single();
      expect(uploadedRow?.audio_storage_path).toMatch(
        /^audio\/[0-9a-f-]{36}\.wav$/
      );
      const uploadedPath = uploadedRow!.audio_storage_path!;

      // 3. Sign in & open /admin/testimonies
      await page.goto("/admin/login", { waitUntil: "load" });
      await page.getByLabel("Email address").fill(tempEmail);
      await page.getByRole("textbox", { name: "Password" }).fill(tempPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 });

      await page.goto("/admin/testimonies", { waitUntil: "networkidle" });
      await expect(
        page.getByText("Private Testimony Audio Storage")
      ).toBeVisible();

      // Verify pastoral-only amber nudge on privateAudioTitle card
      const privateCard = page
        .locator(".mzp-card")
        .filter({ hasText: privateAudioTitle })
        .first();
      await expect(privateCard).toContainText("Pastoral / Pulpit Only");
      await expect(privateCard).toContainText(
        "Summary needed before approving online"
      );

      // Verify NO_TEXT_REMAINING guard dialog on audio-only row without summary
      await privateCard.getByRole("button", { name: "Delete Audio" }).click();
      const noTextDialog = page.locator("dialog[open]");
      await expect(noTextDialog).toContainText(
        "No Written Text or Summary Remains"
      );
      await noTextDialog
        .getByRole("button", { name: "Cancel (Add Summary First)" })
        .click();
      await expect(noTextDialog).toHaveCount(0);
      await expect(privateCard.locator("audio")).toHaveCount(1);

      // Verify moderation player & signed URL on uploaded audio card
      const audioCard = page
        .locator(".mzp-card")
        .filter({ hasText: audioTitle })
        .first();
      await expect(audioCard).toContainText("Public Voice Consent");
      const adminAudioEl = audioCard.locator('audio[preload="none"]');
      await expect(adminAudioEl).toHaveCount(1);
      const signedSrc = await adminAudioEl.getAttribute("src");
      expect(signedSrc).toContain("/storage/v1/object/sign/testimony-audio/");
      const rangeCheck = await page.request.get(signedSrc!, {
        headers: { Range: "bytes=0-15" },
      });
      expect([200, 206]).toContain(rangeCheck.status());

      // Save Pulpit Summary & Approve
      await audioCard.getByLabel(/Pulpit Summary Notes/i).fill(summaryText);
      await audioCard.getByRole("button", { name: "Save Summary" }).click();
      await expect(audioCard.getByRole("button", { name: "Save Summary" })).toBeDisabled({
        timeout: 10000,
      });
      await audioCard.getByRole("button", { name: "Approve" }).click();
      await expect(audioCard).toContainText("APPROVED", { timeout: 10000 });

      // 4. Verify public /testimonies plays approved consented audio & leaks NO unconsented paths or raw RPC fields
      await page.goto("/testimonies", { waitUntil: "networkidle" });
      const publicHtml = await page.content();
      expect(publicHtml).toContain(audioTitle);
      expect(publicHtml).toContain(summaryText);
      expect(publicHtml).not.toContain('"audio_storage_path"');
      expect(publicHtml).not.toContain(privateAudioPath);
      const publicCard = page
        .locator("article")
        .filter({ hasText: audioTitle })
        .first();
      const publicAudioEl = publicCard.locator('audio[preload="none"]');
      await expect(publicAudioEl).toHaveCount(1);
      const publicAudioSrc = await publicAudioEl.getAttribute("src");
      expect(publicAudioSrc).toContain(
        `/storage/v1/object/sign/testimony-audio/${uploadedPath}?token=`
      );

      // 5. Return to /admin/testimonies & run 1-click Delete Audio via native <ModalDialog>
      await page.goto("/admin/testimonies", { waitUntil: "networkidle" });
      const reloadCard = page
        .locator(".mzp-card")
        .filter({ hasText: audioTitle })
        .first();
      await reloadCard.getByRole("button", { name: "Delete Audio" }).click();
      const dialog = page.locator("dialog[open]");
      await expect(dialog).toContainText("Delete Audio Recording?");
      await dialog
        .getByRole("button", { name: "Confirm Delete Audio" })
        .click();
      await expect(reloadCard.locator("audio")).toHaveCount(0, {
        timeout: 10000,
      });
      await expect(reloadCard.getByLabel(/Pulpit Summary Notes/i)).toHaveValue(
        summaryText
      );

      // Confirm Storage object was actually deleted (must specifically be not-found, not auth/outage)
      const { error: afterDeleteInfoErr } = await adminClient.storage
        .from("testimony-audio")
        .info(uploadedPath);
      expect(afterDeleteInfoErr).not.toBeNull();
      const errStatus =
        afterDeleteInfoErr && "status" in afterDeleteInfoErr
          ? Number(afterDeleteInfoErr.status)
          : Number.NaN;
      const errStatusCode =
        afterDeleteInfoErr && "statusCode" in afterDeleteInfoErr
          ? Number((afterDeleteInfoErr as { statusCode?: string | number }).statusCode)
          : Number.NaN;
      const errCode =
        afterDeleteInfoErr &&
        "code" in afterDeleteInfoErr &&
        typeof afterDeleteInfoErr.code === "string"
          ? afterDeleteInfoErr.code
          : "";
      const errMessage = (afterDeleteInfoErr?.message ?? "").toLowerCase();
      expect(
        errStatus === 404 ||
          errStatusCode === 404 ||
          errCode === "NoSuchKey" ||
          errMessage.includes("not found") ||
          errMessage.includes("no such key")
      ).toBe(true);

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await adminClient.storage
        .from("testimony-audio")
        .remove([privateAudioPath]);
      await cleanupE2EData(adminClient);
      if (createdUserId) {
        await adminClient.from("admin_profiles").delete().eq("id", createdUserId);
        await adminClient.auth.admin.deleteUser(createdUserId);
      }
    }
  });
});
