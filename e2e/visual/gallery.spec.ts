import { expect, test } from "../fixtures/test.js";
import { DevUiPage } from "../pages/dev-ui.page.js";
import { ThemePage } from "../pages/theme.page.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { ThemeName } from "../pages/theme.page.js";
import type { Page } from "@playwright/test";

const THEMES: readonly ThemeName[] = ["light", "dark"];

test.beforeEach(() => {
  requireVisualContainer();
});

for (const name of THEMES) {
  test(`the gallery at 1180x820 matches the ${name} baseline`, async ({ page }) => {
    await new ThemePage(page).useStored(name);
    await new DevUiPage(page).open();
    await expectAppScreenshot(page, `gallery-${name}`, APP_SCREENSHOT_SIZES.compact, {
      fullPage: true,
    });
  });
}

/** Scrolls the sensor cards of the run-screen section to the middle of the window and rests the pointer in a corner. */
async function showSensorCards(page: Page, gallery: DevUiPage, first = "ECG leads"): Promise<void> {
  await gallery.sensorSwitch(first).evaluate((card) => {
    card.scrollIntoView({ block: "center" });
  });
  await page.mouse.move(2, 2);
}

for (const name of THEMES) {
  test(`MX-115 MX-03 the sensor cards of the gallery in the ${name} theme: on, off, busy, disabled, a long label and the placeholder match the baseline`, async ({
    page,
  }) => {
    await new ThemePage(page).useStored(name);
    const gallery = new DevUiPage(page);
    await gallery.open();
    await showSensorCards(page, gallery);
    await expect(gallery.sensorSwitch("SpO2 sensor")).toHaveAttribute("aria-busy", "true");
    await expectAppScreenshot(page, `gallery-sensor-cards-${name}`, APP_SCREENSHOT_SIZES.compact);
  });
}

test("MX-115 the sensor cards of the gallery with the pointer over one card and the keyboard focus on another show the hover tint of the whole card and the 3 px focus ring around it", async ({
  page,
}) => {
  await new ThemePage(page).useStored("light");
  const gallery = new DevUiPage(page);
  await gallery.open();
  await showSensorCards(page, gallery);
  await gallery.sensorSwitch("Temperature probe").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(gallery.sensorSwitch("Temperature probe")).toBeFocused();
  // A corner of the card is its padding: the hover tint is the whole card, not the track or the label.
  const box = await gallery.sensorSwitch("ECG leads").boundingBox();
  await page.mouse.move((box?.x ?? 0) + 3, (box?.y ?? 0) + 3);
  await expectAppScreenshot(page, "gallery-sensor-cards-focus", APP_SCREENSHOT_SIZES.compact);
});

test("MX-115 the sensor cards of the gallery in Ukrainian cut the long label with an ellipsis on one line", async ({
  page,
}) => {
  await new ThemePage(page).useStored("light");
  const gallery = new DevUiPage(page);
  await gallery.open();
  await gallery.languageSelect().selectOption("uk");
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await showSensorCards(page, gallery, "ЕКГ-відведення");
  await expectAppScreenshot(page, "gallery-sensor-cards-uk", APP_SCREENSHOT_SIZES.compact);
});
