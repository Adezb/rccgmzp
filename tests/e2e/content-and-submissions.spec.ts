import { expect, test } from "@playwright/test";
import {
  cleanupE2EData,
  createTestSupabaseClients,
  E2E_PREFIX,
  E2E_SLUG_PREFIX,
} from "../helpers/load-env";

const RUN_ID = Date.now().toString(36);
const TEXT_SERMON_SLUG = `${E2E_SLUG_PREFIX}text-${RUN_ID}`;
const MEDIA_SERMON_SLUG = `${E2E_SLUG_PREFIX}media-${RUN_ID}`;
const UPCOMING_EVENT_TITLE = `${E2E_PREFIX} Victory Convocation ${RUN_ID}`;
const UPCOMING_SQUARE_EVENT_TITLE = `${E2E_PREFIX} Worship Summit ${RUN_ID}`;
const UPCOMING_EVENT_THEME = `${E2E_PREFIX} Season of Overflow`;
const PAST_EVENT_TITLE = `${E2E_PREFIX} Past Thanksgiving ${RUN_ID}`;
const ANON_TESTIMONY_TITLE = `${E2E_PREFIX} Masked Praise ${RUN_ID}`;
const ANON_SECRET_NAME = `${E2E_PREFIX} Secret Real Name`;
const ANON_SECRET_EMAIL = "hidden-wall-secret@example.com";

test.describe("Content modules & anonymous public submissions", () => {
  const { adminClient } = createTestSupabaseClients();

  test.beforeAll(async () => {
    await cleanupE2EData(adminClient);

    const { error: sermonErr } = await adminClient.from("sermons").insert([
      {
        title: `${E2E_PREFIX} Walk in Holiness ${RUN_ID}`,
        slug: TEXT_SERMON_SLUG,
        preacher: "Pastor-in-Charge",
        scripture_reference: "Obadiah 1:17",
        sermon_date: "2026-12-01",
        devotional_text: `${E2E_PREFIX} Text-only devotional verifying ADR-0004 fallback rendering.`,
        youtube_url: null,
        cover_image_url: null,
        audio_mp3_url: null,
        is_published: true,
      },
      {
        title: `${E2E_PREFIX} Fountain of Grace ${RUN_ID}`,
        slug: MEDIA_SERMON_SLUG,
        preacher: "Assistant Pastor",
        scripture_reference: "John 1:16",
        sermon_date: "2026-12-02",
        devotional_text: `${E2E_PREFIX} Media-rich sermon verifying YouTube, audio, and MP3 download link.`,
        youtube_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        cover_image_url: "/images/rccg-site-icon.png",
        audio_mp3_url:
          "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/sermon-audio/e2e-sample.mp3",
        is_published: true,
      },
    ]);
    if (sermonErr) throw sermonErr;

    const { error: eventErr } = await adminClient.from("events").insert([
      {
        title: UPCOMING_EVENT_TITLE,
        slug: `${E2E_SLUG_PREFIX}upcoming-${RUN_ID}`,
        theme: UPCOMING_EVENT_THEME,
        description: `${E2E_PREFIX} Upcoming sanctuary service gathering.`,
        start_at: "2027-07-12T09:00:00.000Z",
        location: "Main Sanctuary, Gbagada",
        flyer_image_url: "/images/hero-events.webp",
        is_published: true,
      },
      {
        title: UPCOMING_SQUARE_EVENT_TITLE,
        slug: `${E2E_SLUG_PREFIX}upcoming-square-${RUN_ID}`,
        theme: `${E2E_PREFIX} Square Flyer Check`,
        description: `${E2E_PREFIX} Upcoming worship summit verifying uncropped square flyer framing.`,
        start_at: "2027-07-19T09:00:00.000Z",
        location: "Main Sanctuary, Gbagada",
        flyer_image_url: "/images/rccg-site-icon.png",
        is_published: true,
      },
      {
        title: PAST_EVENT_TITLE,
        slug: `${E2E_SLUG_PREFIX}past-${RUN_ID}`,
        theme: `${E2E_PREFIX} Past Harvest Theme`,
        description: `${E2E_PREFIX} Completed parish programme.`,
        start_at: "2024-05-12T09:00:00.000Z",
        location: "Main Sanctuary, Gbagada",
        flyer_image_url: null,
        is_published: true,
      },
    ]);
    if (eventErr) throw eventErr;

    const { error: testimonyErr } = await adminClient.from("testimonies").insert({
      author_name: ANON_SECRET_NAME,
      author_email: ANON_SECRET_EMAIL,
      author_phone: "+2348099001122",
      category: "Thanksgiving",
      title: ANON_TESTIMONY_TITLE,
      body: `${E2E_PREFIX} Praising God for answered prayers with masked attribution.`,
      is_anonymous: true,
      consent_read_in_service: true,
      consent_publish_online: true,
      status: "approved",
      is_read_in_service: false,
    });
    if (testimonyErr) throw testimonyErr;
  });

  test.afterAll(async () => {
    await cleanupE2EData(adminClient);
  });

  test("Sermons render text-only default cover vs conditional YouTube, audio & Download MP3", async ({
    page,
  }) => {
    await page.goto(`/sermons/${TEXT_SERMON_SLUG}`, {
      waitUntil: "networkidle",
    });
    await expect(page.locator("article img")).toHaveCount(1);
    const coverImg = page.locator("article img").first();
    await expect(coverImg).toHaveAttribute(
      "src",
      /sermon-image\.webp/
    );
    await expect(coverImg).toHaveCSS("object-fit", "cover");
    await expect(page.getByTestId("sermon-cover-backdrop")).toHaveCount(0);
    await expect(page.locator("audio")).toHaveCount(0);
    await expect(page.locator('iframe[src*="youtube"]')).toHaveCount(0);

    await page.goto(`/sermons/${MEDIA_SERMON_SLUG}`, {
      waitUntil: "networkidle",
    });
    await expect(page.locator("article img")).toHaveCount(1);
    const customCoverImg = page.locator("article img").first();
    await expect(customCoverImg).toHaveAttribute(
      "src",
      /rccg-site-icon\.png/
    );
    const customCoverLoaded = await customCoverImg.evaluate(
      (img) =>
        img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0
    );
    expect(customCoverLoaded).toBe(true);
    await expect(customCoverImg).toHaveCSS("object-fit", "contain");
    const detailBackdrop = page.getByTestId("sermon-cover-backdrop");
    await expect(detailBackdrop).toHaveCount(1);
    await expect(detailBackdrop).toHaveAttribute("aria-hidden", "true");
    await expect
      .poll(() =>
        detailBackdrop.evaluate((el) => getComputedStyle(el).backgroundImage)
      )
      .toContain("rccg-site-icon.png");

    await expect(
      page.locator('iframe[src*="youtube-nocookie.com"]')
    ).toHaveCount(1);
    await expect(page.locator('audio[preload="none"]')).toHaveCount(1);
    const mp3Link = page
      .locator("a[download]")
      .filter({ hasText: "Download MP3" });
    await expect(mp3Link).toHaveAttribute(
      "href",
      new RegExp(`download=${MEDIA_SERMON_SLUG}\\.mp3`)
    );

    await page.goto(`/sermons?q=${encodeURIComponent(RUN_ID)}`, {
      waitUntil: "networkidle",
    });
    const textCard = page
      .locator("main article, main .group")
      .filter({ hasText: `Walk in Holiness ${RUN_ID}` })
      .first();
    const mediaCard = page
      .locator("main article, main .group")
      .filter({ hasText: `Fountain of Grace ${RUN_ID}` })
      .first();

    await expect(textCard).toBeVisible();
    await expect(mediaCard).toBeVisible();

    await expect(textCard.locator("img")).toHaveCount(1);
    await expect(textCard.locator("img")).toHaveCSS("object-fit", "cover");
    await expect(
      textCard.getByTestId("sermon-cover-backdrop")
    ).toHaveCount(0);

    await expect(mediaCard.locator("img")).toHaveCount(1);
    await expect(mediaCard.locator("img")).toHaveCSS("object-fit", "contain");
    const mediaCardBackdrop = mediaCard.getByTestId("sermon-cover-backdrop");
    await expect(mediaCardBackdrop).toHaveCount(1);
    await expect(mediaCardBackdrop).toHaveAttribute("aria-hidden", "true");

    const heights = await page.evaluate(
      ({ textSlug, mediaSlug }) => {
        const findCardHeight = (slug: string) => {
          const link = document.querySelector(`a[href="/sermons/${slug}"]`);
          const card = link?.closest(".group");
          const cover = card?.querySelector(".aspect-video");
          return cover ? cover.getBoundingClientRect().height : 0;
        };
        return {
          textHeight: findCardHeight(textSlug),
          mediaHeight: findCardHeight(mediaSlug),
          noOverflow:
            document.documentElement.scrollWidth <= window.innerWidth,
        };
      },
      { textSlug: TEXT_SERMON_SLUG, mediaSlug: MEDIA_SERMON_SLUG }
    );
    expect(heights.textHeight).toBeGreaterThan(0);
    expect(heights.mediaHeight).toBeGreaterThan(0);
    expect(Math.abs(heights.textHeight - heights.mediaHeight)).toBeLessThanOrEqual(
      2
    );
    expect(heights.noOverflow).toBe(true);
  });

  test("Events Upcoming/Past tabs and optional program theme display", async ({
    page,
    context,
  }) => {
    await page.goto("/events", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText(UPCOMING_EVENT_TITLE);
    await expect(page.locator("main")).toContainText(UPCOMING_EVENT_THEME);
    await expect(page.locator("main")).toContainText(
      UPCOMING_SQUARE_EVENT_TITLE
    );
    await expect(page.locator("main")).not.toContainText(PAST_EVENT_TITLE);

    const widescreenCard = page
      .locator("main .group")
      .filter({ hasText: UPCOMING_EVENT_TITLE })
      .first();
    const squareCard = page
      .locator("main .group")
      .filter({ hasText: UPCOMING_SQUARE_EVENT_TITLE })
      .first();

    await widescreenCard.scrollIntoViewIfNeeded();
    const widescreenImg = widescreenCard.locator("img");
    await expect(widescreenImg).toHaveCount(1);
    await expect(widescreenImg).toHaveCSS("object-fit", "contain");
    await expect
      .poll(() =>
        widescreenImg.evaluate(
          (img) =>
            img instanceof HTMLImageElement &&
            img.complete &&
            img.naturalWidth > 0
        )
      )
      .toBe(true);
    const widescreenBackdrop = widescreenCard.getByTestId(
      "event-flyer-backdrop"
    );
    await expect(widescreenBackdrop).toHaveCount(1);
    await expect(widescreenBackdrop).toHaveAttribute("aria-hidden", "true");
    await expect
      .poll(() =>
        widescreenBackdrop.evaluate((el) => getComputedStyle(el).backgroundImage)
      )
      .toContain("hero-events.webp");

    await squareCard.scrollIntoViewIfNeeded();
    const squareImg = squareCard.locator("img");
    await expect(squareImg).toHaveCount(1);
    await expect(squareImg).toHaveCSS("object-fit", "contain");
    await expect
      .poll(() =>
        squareImg.evaluate(
          (img) =>
            img instanceof HTMLImageElement &&
            img.complete &&
            img.naturalWidth > 0
        )
      )
      .toBe(true);
    const squareBackdrop = squareCard.getByTestId("event-flyer-backdrop");
    await expect(squareBackdrop).toHaveCount(1);
    await expect(squareBackdrop).toHaveAttribute("aria-hidden", "true");
    await expect
      .poll(() =>
        squareBackdrop.evaluate((el) => getComputedStyle(el).backgroundImage)
      )
      .toContain("rccg-site-icon.png");

    const widescreenFrameBox = await widescreenCard
      .getByTestId("event-flyer-frame")
      .boundingBox();
    const squareFrameBox = await squareCard
      .getByTestId("event-flyer-frame")
      .boundingBox();
    expect(widescreenFrameBox?.height ?? 0).toBeGreaterThan(0);
    expect(squareFrameBox?.height ?? 0).toBeGreaterThan(0);
    expect(
      Math.abs((widescreenFrameBox?.height ?? 0) - (squareFrameBox?.height ?? 0))
    ).toBeLessThanOrEqual(2);

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(noOverflow).toBe(true);

    try {
      await context.setOffline(true);
      await expect(
        widescreenCard.getByTestId("event-flyer-offline-card")
      ).toBeVisible();
      await expect(
        widescreenCard.getByTestId("event-flyer-backdrop")
      ).toHaveCount(0);
      await expect(
        widescreenCard.locator('img[src*="hero-events.webp"]')
      ).toHaveCount(0);
    } finally {
      await context.setOffline(false);
    }
    await expect(
      widescreenCard.getByTestId("event-flyer-backdrop")
    ).toHaveCount(1);

    await page.getByRole("link", { name: "Past Events" }).click();
    await expect(page).toHaveURL(/view=past/);
    await expect(page.locator("main")).toContainText(PAST_EVENT_TITLE);
    const pastCard = page
      .locator("main .group")
      .filter({ hasText: PAST_EVENT_TITLE })
      .first();
    await expect(pastCard).toBeVisible();
    await expect(pastCard.locator("img")).toHaveCount(0);
    await expect(pastCard.getByTestId("event-flyer-backdrop")).toHaveCount(0);
  });

  test("Testimonies mask anonymous authors cleanly and allow no-login UI submission", async ({
    page,
  }, testInfo) => {
    await page.goto("/testimonies", { waitUntil: "networkidle" });

    const pageHtml = await page.content();
    expect(pageHtml).toContain(ANON_TESTIMONY_TITLE);
    expect(pageHtml).toContain("Anonymous Member");
    expect(pageHtml).not.toContain(ANON_SECRET_NAME);
    expect(pageHtml).not.toContain(ANON_SECRET_EMAIL);
    expect(pageHtml).not.toContain("+2348099001122");

    const form = page.locator("#share-testimony form");
    await form.getByLabel(/Your Full Name/i).fill(`${E2E_PREFIX} Testifier ${testInfo.project.name}`);
    await form.getByLabel(/Publish anonymously/i).check();
    await form.getByLabel(/Testimony Category/i).selectOption("Healing");
    await form
      .getByLabel(/Testimony Headline/i)
      .fill(`${E2E_PREFIX} UI Healing Praise ${RUN_ID}`);
    await form
      .getByRole("textbox", { name: /Your Testimony/i })
      .fill(`${E2E_PREFIX} Thanking the Lord Jesus for complete restoration and joy.`);

    await form.getByRole("button", { name: "Submit Testimony" }).click();
    await expect(
      form.locator('[role="status"]')
    ).toContainText("Praise the Lord", { timeout: 10000 });
  });

  test("Permissions-Policy allows same-origin microphone & Voice Note mode toggles cleanly without overflow", async ({
    page,
  }) => {
    const homeRes = await page.goto("/", { waitUntil: "load" });
    const homePolicy = homeRes?.headers()["permissions-policy"] ?? "";
    expect(homePolicy).toContain("microphone=(self)");
    expect(homePolicy).toContain("camera=()");
    expect(homePolicy).toContain("geolocation=()");

    const testRes = await page.goto("/testimonies", { waitUntil: "networkidle" });
    const testPolicy = testRes?.headers()["permissions-policy"] ?? "";
    expect(testPolicy).toContain("microphone=(self)");
    expect(testPolicy).toContain("camera=()");
    expect(testPolicy).toContain("geolocation=()");

    const form = page.locator("#share-testimony form");
    await form.getByRole("tab", { name: /Record \/ Upload Voice Note/i }).click();
    await expect(
      form.getByRole("button", { name: /Upload Audio File/i })
    ).toBeVisible();

    const onlineCheckbox = form.getByLabel(
      /Allow publishing on the parish website/i
    );
    const publicVoiceCheckbox = form.getByLabel(
      /Allow my voice recording to be played publicly/i
    );

    // Default privacy-by-design: unchecked even when online publishing is checked
    await expect(publicVoiceCheckbox).not.toBeChecked();
    await expect(publicVoiceCheckbox).toBeEnabled();
    await publicVoiceCheckbox.check();
    await expect(publicVoiceCheckbox).toBeChecked();

    // Unchecking online publishing automatically disables & unchecks public voice consent
    await onlineCheckbox.uncheck();
    await expect(publicVoiceCheckbox).not.toBeChecked();
    await expect(publicVoiceCheckbox).toBeDisabled();

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(noOverflow).toBe(true);

    // Switching back to Write Testimony cleanly restores written mode
    await form.getByRole("tab", { name: /Write Testimony/i }).click();
    await expect(
      form.getByRole("textbox", { name: /Your Testimony/i })
    ).toBeVisible();
  });

  test("Confidential Prayer Request and Contact forms validate & submit cleanly", async ({
    page,
  }, testInfo) => {
    await page.goto("/prayer-request", { waitUntil: "networkidle" });
    const prayerForm = page.locator("main form");
    await prayerForm.getByLabel(/Submit completely anonymously/i).check();
    await prayerForm
      .getByLabel(/Your Prayer Request/i)
      .fill(
        `${E2E_PREFIX} Anonymous prayer request from ${testInfo.project.name} (${RUN_ID}).`
      );
    await prayerForm
      .getByRole("button", { name: "Submit Prayer Request" })
      .click();
    await expect(prayerForm.locator('[role="status"]')).toContainText(
      "in strict confidence",
      { timeout: 10000 }
    );

    await page.goto("/contact", { waitUntil: "networkidle" });
    const contactForm = page.locator("main form");
    await contactForm
      .getByLabel(/Your Name/i)
      .fill(`${E2E_PREFIX} Contact Visitor ${testInfo.project.name}`);
    await contactForm
      .getByLabel(/Email Address/i)
      .fill("e2e-contact-visitor@example.com");
    await contactForm
      .getByLabel(/Subject/i)
      .fill(`${E2E_PREFIX} Ministry Enquiry ${RUN_ID}`);
    await contactForm
      .getByLabel(/Message/i)
      .fill(
        `${E2E_PREFIX} Would like to connect with the Technical/Media Team (${RUN_ID}).`
      );
    await contactForm.getByRole("button", { name: "Send Message" }).click();
    await expect(contactForm.locator('[role="status"]')).toContainText(
      "Thank you for contacting RCCG Mount Zion Parish",
      { timeout: 10000 }
    );
  });
});
