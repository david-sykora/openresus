import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { DevicePickerPage } from "../pages/device-picker.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { startSession } from "../support/monitor-b8-steps.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { ThemeName } from "../pages/theme.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { AppScreenshotSize } from "./visual-support.js";
import type { Locator, Page } from "@playwright/test";

/** The phone size of the participant's picker. */
const PHONE_SCREENSHOT_SIZE: AppScreenshotSize = { width: 390, height: 844 };

/** The desktop size of the participant's picker: from `--split` (1100 px), 1280 x 800. */
const DESKTOP_SCREENSHOT_SIZE: AppScreenshotSize = APP_SCREENSHOT_SIZES.notebook;

/** A tablet between 700 and 1100 px, where the picker keeps the column of a phone (SX-82). */
const TABLET_SCREENSHOT_SIZE: AppScreenshotSize = { width: 900, height: 800 };

test.beforeEach(() => {
  requireVisualContainer();
});

/**
 * Sets the size of the window, brings `first` (when given) 16 px below the top of the window, waits
 * until the pictures that are in it have loaded, and compares the window with the baseline (MP-34,
 * MP-37): the window is changed first, because the cards that come into view with a taller window or
 * a scroll request their pictures only then.
 */
async function expectPickerScreenshot(
  page: Page,
  picker: DevicePickerPage,
  name: string,
  size: AppScreenshotSize,
  first?: Locator,
): Promise<void> {
  await page.setViewportSize({ width: size.width, height: size.height });
  await first?.evaluate((card: HTMLElement): void => {
    // The page scrolls inside its window; the card stands 16 px under the top edge of it.
    const scroller = Array.from(document.querySelectorAll("div")).find(
      (element) => element.scrollHeight > element.clientHeight && element.contains(card),
    );
    scroller?.scrollBy(0, card.getBoundingClientRect().top - 16);
  });
  await picker.waitForVisiblePictures();
  await expectAppScreenshot(page, name, size);
}

/** What a baseline of the picker needs to open it. */
interface PickerLook {
  readonly theme: ThemeName;
  readonly language: "cs" | "uk";
  /** A scenario the instructor chose before the participant opens the picker; none leaves every model free. */
  readonly scenarioId?: string;
}

/**
 * Opens the picker of a session that allows every model, with the stored theme and language, a paused
 * page clock and the mouse out of the way, and waits for its heading.
 */
async function openPicker(
  page: Page,
  serverControl: ServerControl,
  look: PickerLook,
): Promise<DevicePickerPage> {
  const started = await startSession(page, serverControl, false);
  if (look.scenarioId !== undefined) {
    await started.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: look.scenarioId }),
    );
  }
  const picker = new DevicePickerPage(page);
  await picker.useLanguage(look.language);
  await new ThemePage(page).useStored(look.theme);
  await picker.freezeClock();
  await picker.open(started.created.sessionCode);
  await expect(picker.heading()).toBeVisible();
  await expect(picker.rows()).toHaveCount(5);
  await page.mouse.move(600, 4);
  return picker;
}

for (const theme of ["light", "dark"] as const) {
  test(`SX-81 SX-82 MP-20 MP-22 MP-23 MP-28 MP-29 MP-30 MP-36 MP-37 the picker with the device pictures in the ${theme} theme matches the baselines on a phone and a desktop`, async ({
    page,
    serverControl,
  }) => {
    const picker = await openPicker(page, serverControl, { theme, language: "cs" });
    await expectPickerScreenshot(page, picker, `device-picker-${theme}`, PHONE_SCREENSHOT_SIZE);
    await expectPickerScreenshot(page, picker, `device-picker-${theme}`, DESKTOP_SCREENSHOT_SIZE);
  });
}

test("SX-82 MP-24 MP-28 MP-33 MP-37 the picker with the adult ALS scenario chosen shows MonitorB8, MonitorD3 and MonitorG1 locked with their grey pictures and the missing words, phone, light", async ({
  page,
  serverControl,
}) => {
  const picker = await openPicker(page, serverControl, {
    theme: "light",
    language: "cs",
    scenarioId: "als-adult",
  });
  await expect(picker.lockedRow("MonitorB8")).toBeVisible();
  await expect(picker.lockedRow("MonitorD3")).toBeVisible();
  await expect(picker.lockedRow("MonitorG1")).toBeVisible();
  await expectPickerScreenshot(
    page,
    picker,
    "device-picker-locked",
    PHONE_SCREENSHOT_SIZE,
    picker.lockedRow("MonitorB8"),
  );
});

test("SX-82 MP-25 the picker of an unknown code shows the error and the way back under the line Training, phone, light", async ({
  page,
}) => {
  const picker = new DevicePickerPage(page);
  await picker.useLanguage("cs");
  await new ThemePage(page).useStored("light");
  await picker.freezeClock();
  await picker.open("K7M3QX");
  await expect(page.getByRole("alert")).toHaveText("Trénink s tímto kódem neexistuje.");
  await expect(picker.backLink("← Úvod")).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "device-picker-error", PHONE_SCREENSHOT_SIZE);
});

test("SX-81 MP-22 MP-24 MP-26 MP-36 MP-37 the picker in Ukrainian with a scenario that locks three models and the device pictures matches the baseline, phone, light", async ({
  page,
  serverControl,
}) => {
  const picker = await openPicker(page, serverControl, {
    theme: "light",
    language: "uk",
    scenarioId: "tachycardia-pulse",
  });
  await expect(picker.heading()).toHaveText("Оберіть пристрій");
  await expect(picker.lockedRow("MonitorB8")).toBeVisible();
  await expectPickerScreenshot(
    page,
    picker,
    "device-picker-uk",
    PHONE_SCREENSHOT_SIZE,
    picker.lockedRow("MonitorB8"),
  );
});

test("SX-82 MP-28 MP-29 MP-33 MP-35 MP-37 the picker with the adult ALS scenario chosen shows the cards with grey pictures in two columns on a desktop, light, 1280 x 800", async ({
  page,
  serverControl,
}) => {
  const picker = await openPicker(page, serverControl, {
    theme: "light",
    language: "cs",
    scenarioId: "als-adult",
  });
  await expect(picker.lockedRow("MonitorB8")).toBeVisible();
  await expectPickerScreenshot(
    page,
    picker,
    "device-picker-locked",
    DESKTOP_SCREENSHOT_SIZE,
    picker.lockedRow("MonitorB8"),
  );
});

test("SX-82 MP-35 MP-37 the picker keeps the phone column of at most 440 px with the cards between 700 and 1100 px, light, 900 x 800", async ({
  page,
  serverControl,
}) => {
  const picker = await openPicker(page, serverControl, { theme: "light", language: "cs" });
  await expectPickerScreenshot(page, picker, "device-picker-light", TABLET_SCREENSHOT_SIZE);
});

/** Answers the public lookup of the picker with a body of the test, or holds it for ever (SX-82). */
async function answerLookup(page: Page, body: unknown): Promise<void> {
  await page.route("**/api/sessions/*/public", async (route) => {
    if (body === undefined) {
      // The server never answers, so the lookup stays pending.
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

test("SX-82 the picker while the training is looked up shows the line Training and the quiet status line, phone, light", async ({
  page,
}) => {
  const picker = new DevicePickerPage(page);
  await picker.useLanguage("cs");
  await new ThemePage(page).useStored("light");
  await picker.freezeClock();
  await answerLookup(page, undefined);
  await picker.open("K7M3QX");
  await expect(page.getByRole("status")).toHaveText("Hledání tréninku…");
  await expect(picker.trainingLine()).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "device-picker-loading", PHONE_SCREENSHOT_SIZE);
});
