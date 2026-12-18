import { expect, test } from "../fixtures/test.js";
import { LandingPage } from "../pages/landing.page.js";
import { ThemePage } from "../pages/theme.page.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { ThemeName } from "../pages/theme.page.js";
import type { AppScreenshotSize } from "./visual-support.js";
import type { Page } from "@playwright/test";

/** The phone capture of the landing page, one per theme. */
const PHONE_SCREENSHOT_SIZE: AppScreenshotSize = { width: 390, height: 844 };

/** The first width with the model selector five in a row (`--wide`). */
const WIDE_SCREENSHOT_SIZE: AppScreenshotSize = { width: 1360, height: 800 };

/** The tablet capture: the height of the device box limits the art (LL-25). */
const TABLET_SCREENSHOT_SIZE: AppScreenshotSize = { width: 820, height: 1180 };

/** The baseline name prefix of a theme; the dark names are the ones of the first version. */
function prefixOf(name: ThemeName): string {
  return name === "dark" ? "landing" : "landing-light";
}

test.beforeEach(() => {
  requireVisualContainer();
});

/** Opens the Czech landing page in `name` with a paused page clock and waits for its headline; "How it works" is closed. */
async function openLanding(page: Page, name: ThemeName): Promise<LandingPage> {
  const landing = new LandingPage(page);
  const theme = new ThemePage(page);
  await landing.useCzech();
  await theme.useStored(name);
  await landing.freezeClock();
  await landing.open();
  await expect(
    page.getByRole("heading", { name: "Trénink akutních stavů na jakékoli obrazovce" }),
  ).toBeVisible();
  await expect(name === "dark" ? theme.toggleToLight() : theme.toggleToDark()).toBeVisible();
  return landing;
}

/**
 * A part of the opened section scrolled to the top of the viewport at one size: the top of the
 * region (`step` omitted) or step `step`, counted from 1.
 */
async function captureTimeline(
  page: Page,
  landing: LandingPage,
  name: string,
  size: AppScreenshotSize,
  step?: number,
): Promise<void> {
  await page.setViewportSize(size);
  if (step === undefined) {
    await landing.scrollToSteps();
  } else {
    await landing.scrollToStep(step);
  }
  await expectAppScreenshot(page, name, size);
}

/** Opens the Ukrainian landing page in `name` with a paused page clock and waits for its headline. */
async function openUkrainianLanding(page: Page, name: ThemeName): Promise<LandingPage> {
  const landing = new LandingPage(page);
  const theme = new ThemePage(page);
  await landing.useUkrainian();
  await theme.useStored(name);
  await landing.freezeClock();
  await landing.open();
  await expect(
    page.getByRole("heading", { name: "Тренування невідкладних станів на будь-якому екрані" }),
  ).toBeVisible();
  return landing;
}

for (const name of ["dark", "light"] as const) {
  test(`LL-19 LL-34 LL-52 LL-53 the landing page in Ukrainian in the ${name} theme matches the baselines`, async ({
    page,
  }) => {
    const landing = await openUkrainianLanding(page, name);
    const prefix = `${prefixOf(name)}-uk`;
    await expectAppScreenshot(page, prefix, APP_SCREENSHOT_SIZES.notebook);
    if (name === "light") {
      await expectAppScreenshot(page, `${prefix}-phone`, PHONE_SCREENSHOT_SIZE);
    }
    // The opened section in Ukrainian: longer headings and bullets wrap, the options wrap inside (LL-34).
    if (name === "dark") {
      await captureTimeline(page, landing, `${prefix}-how`, APP_SCREENSHOT_SIZES.notebook);
    } else {
      await captureTimeline(page, landing, `${prefix}-how-phone`, PHONE_SCREENSHOT_SIZE);
    }
  });
}

/** The small phone: the width where the header row of the logo tile, the name, the language and the theme is tightest (LL-41). */
const SMALL_PHONE_SCREENSHOT_SIZE: AppScreenshotSize = { width: 360, height: 740 };

test("LL-41 LL-53 the landing header with the logo tile, OpenResus, the language and the theme on one row at 360 px in Ukrainian matches the baseline", async ({
  page,
}) => {
  await openUkrainianLanding(page, "light");
  await expectAppScreenshot(page, "landing-light-uk-small", SMALL_PHONE_SCREENSHOT_SIZE);
});

for (const name of ["dark", "light"] as const) {
  test(`LL-42 LL-43 LL-53 the landing page in the ${name} theme scrolled by a wheel to the hairline between the first screen and the section matches the baseline, and the control brings the section to the top`, async ({
    page,
  }) => {
    const landing = await openLanding(page, name);
    const prefix = prefixOf(name);
    await page.setViewportSize(APP_SCREENSHOT_SIZES.notebook);
    await landing.openHowItWorks();
    await landing.scrollPageTo(400);
    await landing.waitForVisiblePictures();
    await expectAppScreenshot(page, `${prefix}-scrolling`, APP_SCREENSHOT_SIZES.notebook);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await landing.scrollPageTo(0);
    await landing.stepsToggle().click();
    await expect(landing.stepsHeading()).toBeFocused();
    await landing.waitForVisiblePictures();
    await expectAppScreenshot(page, `${prefix}-scrolled-to-section`, APP_SCREENSHOT_SIZES.notebook);
  });
}

/** Holds the create request open, so the "New training" button stays busy (LL-09). */
async function holdCreateRequest(page: Page): Promise<void> {
  await page.route("**/api/sessions", () => new Promise<void>(() => undefined));
}

/** Answers the create request with the rate limit, so the create error shows (LL-10). */
async function rateLimitCreate(page: Page): Promise<void> {
  await page.route("**/api/sessions", async (route) => {
    await route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({ error: "rateLimited" }),
    });
  });
}

for (const name of ["dark", "light"] as const) {
  test(`LL-01 LL-02 LL-03 LL-04 LL-19 LL-52 LL-53 the first screen of the landing page in the ${name} theme matches the baselines at a phone and three desktop sizes`, async ({
    page,
  }) => {
    await openLanding(page, name);
    const prefix = prefixOf(name);
    await expectAppScreenshot(page, `${prefix}-phone`, PHONE_SCREENSHOT_SIZE);
    await expectAppScreenshot(page, prefix, APP_SCREENSHOT_SIZES.notebook);
    await expectAppScreenshot(page, prefix, APP_SCREENSHOT_SIZES.compact);
    await expectAppScreenshot(page, prefix, APP_SCREENSHOT_SIZES.large);
  });

  test(`LL-08 LL-09 LL-10 LL-19 LL-53 the errors and the busy state of the landing page in the ${name} theme match the baselines`, async ({
    page,
  }) => {
    const landing = await openLanding(page, name);
    const prefix = prefixOf(name);
    await rateLimitCreate(page);
    await landing.codeField().fill("ab");
    await landing.connectButton().click();
    await landing.createButton().click();
    await expect(landing.alerts()).toHaveCount(2);
    await expectAppScreenshot(page, `${prefix}-errors-phone`, PHONE_SCREENSHOT_SIZE);
    await expectAppScreenshot(page, `${prefix}-errors`, APP_SCREENSHOT_SIZES.notebook);
    await page.unroute("**/api/sessions");
    await holdCreateRequest(page);
    await landing.codeField().fill("");
    await landing.createButton().click();
    await expect(page.getByRole("button", { name: "Vytvářím trénink…" })).toBeDisabled();
    await expectAppScreenshot(page, `${prefix}-busy-phone`, PHONE_SCREENSHOT_SIZE);
  });

  test(`LL-13 LL-19 About on the landing page in the ${name} theme matches the baselines as a sheet and as a centred dialog`, async ({
    page,
  }) => {
    const landing = await openLanding(page, name);
    const prefix = prefixOf(name);
    for (const [suffix, size] of [
      ["about-phone", PHONE_SCREENSHOT_SIZE],
      ["about", APP_SCREENSHOT_SIZES.notebook],
    ] as const) {
      await page.setViewportSize(size);
      await landing.aboutButton().click();
      await expect(page.getByRole("dialog", { name: "O aplikaci" })).toBeVisible();
      await expectAppScreenshot(page, `${prefix}-${suffix}`, size);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();
    }
  });

  test(`LL-20 LL-21 LL-22 LL-24 LL-25 LL-26 LL-27 LL-34 the opened How it works in the ${name} theme matches the baselines at a phone, a tablet and a desktop`, async ({
    page,
  }) => {
    const landing = await openLanding(page, name);
    const prefix = prefixOf(name);
    await captureTimeline(page, landing, `${prefix}-how`, APP_SCREENSHOT_SIZES.notebook);
    await captureTimeline(page, landing, `${prefix}-how-phone`, PHONE_SCREENSHOT_SIZE);
    await captureTimeline(page, landing, `${prefix}-step2-phone`, PHONE_SCREENSHOT_SIZE, 2);
    await captureTimeline(page, landing, `${prefix}-step3-phone`, PHONE_SCREENSHOT_SIZE, 3);
    // The device fronts are transparent around the device and stand on the page without a frame (LL-25).
    await captureTimeline(page, landing, `${prefix}-step2`, APP_SCREENSHOT_SIZES.notebook, 2);
    // The MonitorL15 front has a transparent backdrop that must show no halo on either theme.
    await landing.modelOption("MonitorL15").click();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-l15-device-640/u);
    await captureTimeline(page, landing, `${prefix}-step2-l15`, APP_SCREENSHOT_SIZES.notebook, 2);
    // The MonitorB8 front is nearly square: the box limits it by its height on a desktop (LL-25).
    await landing.modelOption("MonitorB8").click();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-b8-device-640/u);
    await captureTimeline(page, landing, `${prefix}-step2-b8`, APP_SCREENSHOT_SIZES.notebook, 2);
    // The MonitorD3 front is between the two.
    await landing.modelOption("MonitorD3").click();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-d3-device-640/u);
    await captureTimeline(page, landing, `${prefix}-step2-d3`, APP_SCREENSHOT_SIZES.notebook, 2);
    // Between a phone and the split the fixed height of the box limits the art (LL-25).
    await captureTimeline(page, landing, `${prefix}-step2-tablet`, TABLET_SCREENSHOT_SIZE, 2);
    await captureTimeline(page, landing, `${prefix}-step3`, APP_SCREENSHOT_SIZES.notebook, 3);
    // From --wide the five model options stand in a row; MonitorD3 is the chosen one by now.
    await captureTimeline(page, landing, `${prefix}-step2-wide`, WIDE_SCREENSHOT_SIZE, 2);
    // MonitorG1 has no front art: its picture is its screen, 16 to 9, not framed in a housing.
    await landing.modelOption("MonitorG1").click();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-g1-device-640/u);
    await captureTimeline(page, landing, `${prefix}-step2-g1`, APP_SCREENSHOT_SIZES.notebook, 2);
    await captureTimeline(page, landing, `${prefix}-step2-g1-wide`, WIDE_SCREENSHOT_SIZE, 2);
  });

  test(`LL-31 LL-34 the large picture in the dialog in the ${name} theme matches the baselines on a desktop and on a phone`, async ({
    page,
  }) => {
    const landing = await openLanding(page, name);
    const prefix = prefixOf(name);
    for (const [suffix, size] of [
      ["dialog", APP_SCREENSHOT_SIZES.notebook],
      ["dialog-phone", PHONE_SCREENSHOT_SIZE],
    ] as const) {
      await page.setViewportSize(size);
      await landing.scrollToStep(3);
      await landing.stepPicture(3).click();
      await expect(landing.dialog()).toBeVisible();
      await landing.waitForVisiblePictures();
      await expectAppScreenshot(page, `${prefix}-${suffix}`, size);
      await page.keyboard.press("Escape");
      await expect(landing.dialog()).toBeHidden();
    }
  });
}
