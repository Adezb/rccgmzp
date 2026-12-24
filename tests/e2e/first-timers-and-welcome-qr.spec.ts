import { expect, test } from "@playwright/test";
import { getCurrentLagosDateInfo } from "../../src/lib/validators/first-timer";
import { createTestSupabaseClients, E2E_PREFIX } from "../helpers/load-env";

async function runCleanupStep(
  cleanupErrors: string[],
  label: string,
  fn: () => PromiseLike<{ error?: { message?: string } | null } | void>
) {
  try {
    const res = await fn();
    if (res && "error" in res && res.error) {
      cleanupErrors.push(`${label}: ${res.error.message ?? String(res.error)}`);
    }
  } catch (err) {
    cleanupErrors.push(
      `${label}: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

test.describe("Sprint 3A: Digital Welcome Card (/welcome), OBS Welcome QR & Admin Follow-Up", () => {
  test("Public /welcome quick check-in, smart Month/Day cap, progressive disclosure & header single-row nav", async ({
    page,
  }, testInfo) => {
    const { adminClient } = createTestSupabaseClients();
    const runId = Date.now().toString(36);
    const guestName = `${E2E_PREFIX} Guest ${runId}`;
    let primaryError: unknown = null;
    const cleanupErrors: string[] = [];

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    try {
      await page.goto("/", { waitUntil: "load" });
      await expect(
        page.locator('footer a[href="/welcome"]')
      ).toContainText("First-Time Visitor? Connect Here");
      await expect(
        page.locator('#visit-us a[href="/welcome"]')
      ).toContainText("First-Time Visitor? Connect Here");

      // Check desktop header single-row nav budget at 1024px & 1280px
      if (testInfo.project.name === "desktop-1440") {
        for (const width of [1024, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          const navLinks = page.locator('header nav[aria-label="Primary"] a');
          await expect(navLinks).toHaveCount(10); // 9 NAV_ITEMS + Give Online
          for (let i = 0; i < 10; i += 1) {
            await expect(navLinks.nth(i)).toBeVisible();
          }
          const headerMetrics = await page.evaluate(() => {
            const links = Array.from(
              document.querySelectorAll('header nav[aria-label="Primary"] a')
            );
            const rects = links.map((el) => el.getBoundingClientRect());
            const tops = rects.map((r) => Math.round(r.top));
            const minTop = Math.min(...tops);
            const maxTop = Math.max(...tops);
            return {
              linkCount: links.length,
              singleRow: maxTop - minTop <= 8,
              noOverflow:
                document.documentElement.scrollWidth <= window.innerWidth,
            };
          });
          expect(headerMetrics.linkCount).toBe(10); // 9 NAV_ITEMS + Give Online
          expect(headerMetrics.singleRow).toBe(true);
          expect(headerMetrics.noOverflow).toBe(true);
        }
        await page.setViewportSize({ width: 1440, height: 900 });
      }

      await page.goto("/welcome", { waitUntil: "load" });
      await expect(page).toHaveTitle(
        "First-Timer & New Convert Welcome Card | RCCG Mount Zion Parish"
      );

      // Progressive disclosure: born_again_when hidden until "Yes" is selected
      const whenInput = page.getByLabel(
        /When did you give your life to Christ\?/i
      );
      await expect(whenInput).toBeHidden();

      const bornAgainGroup = page.getByRole("group", {
        name: /Are you born again\?/i,
      });
      await bornAgainGroup.getByText("Yes", { exact: true }).click();
      await expect(whenInput).toBeVisible();

      // Smart calendar Day cap (February = 29, April = 30, auto-clears out-of-range day)
      const monthSelect = page.getByLabel("Birth Month");
      const daySelect = page.getByLabel("Birth Day");
      await monthSelect.selectOption("1");
      await daySelect.selectOption("31");
      await monthSelect.selectOption("2");
      await expect(daySelect).toHaveValue("");
      await expect(daySelect.locator("option")).toHaveCount(30); // placeholder + 1..29
      await monthSelect.selectOption("4");
      await expect(daySelect.locator("option")).toHaveCount(31); // placeholder + 1..30
      await monthSelect.selectOption("");

      // Validation error on empty required fields restores focus to first invalid field (Full Name)
      await page.getByRole("button", { name: /Submit Welcome Card/i }).click();
      await expect(
        page.getByText(/Please enter your full name/i)
      ).toBeVisible();
      await expect(page.getByLabel(/Full Name/i)).toBeFocused();

      // Quick check-in with optional email while Resend is disabled in E2E:
      // First simulate a rejected transport response on POST /welcome and assert
      // values stay preserved with retryable feedback (and zero auto-retry).
      await page.getByLabel(/Full Name/i).fill(guestName);
      await page.getByLabel(/Phone \/ WhatsApp Number/i).fill("0803 555 9012");
      await page.getByLabel(/Email Address/i).fill("guest-e2e@example.com");

      let transportAborts = 0;
      await page.route("**/welcome", async (route) => {
        if (
          route.request().method() === "POST" &&
          route.request().headers()["next-action"]
        ) {
          transportAborts += 1;
          await route.abort("failed");
          return;
        }
        await route.continue();
      });

      await page.getByRole("button", { name: /Submit Welcome Card/i }).click();
      const transportBanner = page.getByTestId("welcome-transport-error");
      await expect(transportBanner).toBeVisible({
        timeout: 10000,
      });
      await expect(transportBanner).toBeFocused();
      await expect(page.getByLabel(/Full Name/i)).toHaveValue(guestName);
      await expect(page.getByLabel(/Phone \/ WhatsApp Number/i)).toHaveValue(
        "0803 555 9012"
      );
      await expect(page.getByLabel(/Email Address/i)).toHaveValue(
        "guest-e2e@example.com"
      );
      await page.waitForTimeout(300);
      expect(transportAborts).toBe(1);

      await page.unroute("**/welcome");
      consoleErrors.length = 0;
      pageErrors.length = 0;

      // Manual retry now succeeds; card confirmation succeeds without claiming a welcome email was sent
      await page.getByRole("button", { name: /Submit Welcome Card/i }).click();

      const confirmation = page.getByTestId("welcome-confirmation-card");
      await expect(confirmation).toBeVisible({ timeout: 15000 });
      await expect(confirmation).toBeFocused();
      await expect(confirmation).toContainText(
        "You are welcome in Jesus Name"
      );
      await expect(confirmation).toContainText("Jesus is Lord");
      await expect(confirmation).not.toContainText(
        "We have also sent a welcome email"
      );
      await expect(
        confirmation.getByRole("link", { name: /Open Digital Hymnal/i })
      ).toBeVisible();

      // Opening another family member's card moves focus to the new card's first control
      await confirmation
        .getByRole("button", {
          name: /Submit another card \(for a family member\)/i,
        })
        .click();
      await expect(
        page.getByRole("radio", { name: /First-Time Worshipper/i })
      ).toBeFocused();

      // Verify persisted row has entry_source = web_qr and follow_up_status = new
      const { data: savedRow, error: fetchErr } = await adminClient
        .from("first_timers")
        .select("*")
        .eq("full_name", guestName)
        .single();
      expect(fetchErr).toBeNull();
      expect(savedRow?.entry_source).toBe("web_qr");
      expect(savedRow?.follow_up_status).toBe("new");

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } catch (err) {
      primaryError = err;
      throw err;
    } finally {
      await runCleanupStep(cleanupErrors, "delete first_timer guestName", () =>
        adminClient.from("first_timers").delete().eq("full_name", guestName)
      );
      if (cleanupErrors.length > 0) {
        throw new Error(
          `Cleanup failed (${cleanupErrors.join("; ")})${
            primaryError
              ? `; primary error: ${primaryError instanceof Error ? primaryError.message : String(primaryError)}`
              : ""
          }`
        );
      }
    }
  });

  test("OBS Presenter Welcome QR button, Q hotkey cycle & /project/live rendering, plus Admin First-Timers console", async ({
    browser,
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440",
      "Run authenticated Presenter + Admin First-Timers flow once on desktop-1440"
    );
    test.setTimeout(90000);

    const { adminClient } = createTestSupabaseClients();
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tempEmail = `e2e-welcome-admin-${runTag}@rccgmzp.test`;
    const tempPassword = `E2e-Welc-${runTag}!8p`;
    let createdUserId: string | null = null;
    let initialProjRow: Record<string, unknown> | null = null;
    let primaryError: unknown = null;
    const cleanupErrors: string[] = [];

    const currentLagos = getCurrentLagosDateInfo();
    const qrGuestName = `${E2E_PREFIX} QR Convert ${runTag}`;
    const paperGuestName = `${E2E_PREFIX} Paper Card ${runTag}`;

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    const obsContext = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const obsPage = await obsContext.newPage();

    try {
      const { data: origProj, error: origProjErr } = await adminClient
        .from("live_projection_state")
        .select("*")
        .eq("id", 1)
        .single();
      expect(origProjErr).toBeNull();
      expect(origProj).toBeTruthy();
      initialProjRow = origProj as Record<string, unknown>;

      const { error: resetProjErr } = await adminClient
        .from("live_projection_state")
        .update({
          mode: "logo",
          active_hymn_number: null,
          slide_type: "title",
          stanza_index: 0,
          qr_overlay: "none",
          revision: Number(origProj!.revision ?? 0) + 1,
        })
        .eq("id", 1);
      expect(resetProjErr).toBeNull();

      // Seed a New Convert needing counseling & celebrating birthday this month
      const { error: seedErr } = await adminClient.from("first_timers").insert({
        visit_type: "new_convert",
        visit_date: currentLagos.isoDate,
        title: "Miss",
        full_name: qrGuestName,
        phone: "0803 777 8899",
        email: "qr-guest@example.com",
        birth_month: currentLagos.month,
        birth_day: 14,
        nearest_bus_stop: "Ifako",
        needs_counseling: true,
        is_born_again: true,
        born_again_when: "Today",
        born_again_where: "RCCG Mount Zion Parish",
        entry_source: "web_qr",
        follow_up_status: "new",
      });
      if (seedErr) throw seedErr;

      // Create temporary active admin
      const { data: userData, error: createUserErr } =
        await adminClient.auth.admin.createUser({
          email: tempEmail,
          password: tempPassword,
          email_confirm: true,
        });
      if (createUserErr || !userData.user) {
        throw createUserErr ?? new Error("Failed to create temp admin user");
      }
      createdUserId = userData.user.id;

      const { error: profileErr } = await adminClient
        .from("admin_profiles")
        .insert({
          id: createdUserId,
          email: tempEmail,
          full_name: `${E2E_PREFIX} Evangelism Admin`,
          role: "editor",
          is_active: true,
        });
      if (profileErr) throw profileErr;

      await page.goto("/admin/login", { waitUntil: "load" });
      await page.getByLabel("Email address").fill(tempEmail);
      await page.getByRole("textbox", { name: "Password" }).fill(tempPassword);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 });

      // 1. Admin Dashboard New First-Timers card & Needs Counseling badge
      await expect(
        page.getByRole("link", { name: "Open New First-Timers" })
      ).toBeVisible();
      await expect(page.getByText(/Needs Counseling/)).toBeVisible();

      // 2. OBS Presenter Welcome QR button + Q hotkey cycle -> /project/live
      await obsPage.goto("/project/live", { waitUntil: "load" });
      await page.goto("/admin/presenter", { waitUntil: "load" });
      await expect(page.getByText("Realtime Broadcast Active")).toBeVisible({
        timeout: 15000,
      });

      const qrGroup = page.getByRole("group", { name: "QR code overlay" });
      await qrGroup.getByRole("button", { name: "Welcome", exact: true }).click();

      const obsQrCard = obsPage.getByTestId("projection-qr-overlay");
      await expect(obsQrCard).toBeVisible({ timeout: 10000 });
      await expect(obsQrCard).toContainText("FIRST TIMERS");
      await expect(obsQrCard).toContainText("Welcome! Scan to Connect");
      await expect(obsQrCard).toContainText(
        "Digital First-Timer & New Convert Card"
      );
      expect(await obsQrCard.getAttribute("data-qr-url")).toMatch(/\/welcome$/);

      // Cycle Q hotkey: welcome -> none -> hymns -> give -> testimonies -> welcome
      await page.keyboard.press("q");
      await expect(obsQrCard).toBeHidden({ timeout: 10000 });
      await page.keyboard.press("q"); // hymns
      await page.keyboard.press("q"); // give
      await page.keyboard.press("q"); // testimonies
      await page.keyboard.press("q"); // welcome
      await expect(obsQrCard).toBeVisible({ timeout: 10000 });
      await expect(obsQrCard).toContainText("FIRST TIMERS");

      // 3. Admin First-Timers console: filters, WhatsApp link, status, notes, Paper Card modal
      await page.goto("/admin/first-timers", { waitUntil: "load" });
      await expect(
        page.getByRole("heading", {
          name: "First-Timers & New Converts Follow-Up",
        })
      ).toBeVisible();

      // Quick filter toggles & search
      await page
        .getByRole("button", { name: /Birthdays This Month/i })
        .click();
      await page.getByRole("button", { name: /Needs Counseling/i }).click();
      await page.getByLabel(/Search guests/i).fill(qrGuestName);
      await expect(page).toHaveURL(/q=/, { timeout: 10000 });

      const guestCard = page.locator("div.mzp-card", {
        hasText: qrGuestName,
      });
      await expect(guestCard).toBeVisible();

      // Verify normalized Nigeria WhatsApp follow-up href
      const waLink = guestCard.getByRole("link", {
        name: /WhatsApp Follow-Up/i,
      });
      await expect(waLink).toHaveAttribute(
        "href",
        /^https:\/\/wa\.me\/2348037778899\?text=/
      );

      // Save Follow-Up Notes & verify transition Contacted -> Integrated excludes record from Needs Counseling
      const notesBox = guestCard.getByLabel("Follow-Up Notes");
      await notesBox.fill("Called and prayed over the phone; invited to Believers Class.");
      await guestCard.getByRole("button", { name: "Save Notes" }).click();
      await expect(
        page.getByText("Follow-up notes saved").first()
      ).toBeVisible({ timeout: 10000 });

      await guestCard.getByRole("button", { name: "Mark Contacted" }).click();
      await expect(guestCard).toContainText("CONTACTED", { timeout: 10000 });
      await expect(guestCard).toContainText(
        `Last handled by ${E2E_PREFIX} Evangelism Admin`
      );

      await guestCard.getByRole("button", { name: "Mark Integrated" }).click();
      await expect(guestCard).toBeHidden({ timeout: 10000 });

      // Reset filters via Reset Filters button and record a Paper Card via modal
      await page.getByRole("button", { name: /Reset Filters/i }).click();
      await expect(
        page.locator("div.mzp-card", { hasText: qrGuestName })
      ).toContainText("INTEGRATED", { timeout: 10000 });

      await page.getByRole("button", { name: /\+ Record Paper Card/i }).click();
      const modal = page.getByRole("dialog", {
        name: "Record Physical Welcome Card",
      });
      await expect(modal).toBeVisible();
      await modal.getByLabel(/Full Name/i).fill(paperGuestName);
      await modal.getByLabel(/Phone Number/i).fill("0902 111 2233");
      await modal.getByRole("button", { name: /Save Paper Card/i }).click();
      await expect(modal).toBeHidden({ timeout: 10000 });

      await expect(page.getByText(paperGuestName)).toBeVisible({
        timeout: 10000,
      });

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } catch (err) {
      primaryError = err;
      throw err;
    } finally {
      await runCleanupStep(cleanupErrors, "close obsContext", () =>
        obsContext.close()
      );
      if (initialProjRow) {
        const projSnapshot = initialProjRow;
        await runCleanupStep(
          cleanupErrors,
          "restore live_projection_state",
          () =>
            adminClient
              .from("live_projection_state")
              .update({
                mode: String(projSnapshot.mode ?? "logo"),
                active_hymn_number:
                  (projSnapshot.active_hymn_number as number | null) ?? null,
                slide_type: String(projSnapshot.slide_type ?? "title"),
                stanza_index: Number(projSnapshot.stanza_index ?? 0),
                qr_overlay: String(projSnapshot.qr_overlay ?? "none"),
                revision: Number(projSnapshot.revision ?? 0) + 10,
              })
              .eq("id", 1)
        );
      }
      await runCleanupStep(cleanupErrors, "delete seeded/paper first_timers", () =>
        adminClient
          .from("first_timers")
          .delete()
          .in("full_name", [qrGuestName, paperGuestName])
      );
      if (createdUserId) {
        const userIdToDelete = createdUserId;
        await runCleanupStep(cleanupErrors, "delete admin_profiles row", () =>
          adminClient.from("admin_profiles").delete().eq("id", userIdToDelete)
        );
        await runCleanupStep(cleanupErrors, "delete temp auth user", () =>
          adminClient.auth.admin.deleteUser(userIdToDelete)
        );
      }
      if (cleanupErrors.length > 0) {
        throw new Error(
          `Cleanup failed (${cleanupErrors.join("; ")})${
            primaryError
              ? `; primary error: ${primaryError instanceof Error ? primaryError.message : String(primaryError)}`
              : ""
          }`
        );
      }
    }
  });
});
