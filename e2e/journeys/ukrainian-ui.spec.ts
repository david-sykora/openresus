import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { DeviceSettingsPage } from "../pages/device-settings.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { LandingPage } from "../pages/landing.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import { UkrainianPage } from "../pages/ukrainian.page.js";

import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const PHONE = { width: 360, height: 740 } as const;

const HEADLINE = "Тренування невідкладних станів на будь-якому екрані";

/**
 * The control link of the page More is cut with an ellipsis by design (SX-77): the read-only field holds the
 * whole link, selectable, and scrolls inside itself.
 */
const CONTROL_LINK_CUT = 'input "" is cut with an ellipsis';

/**
 * Nothing of the page is cut off: no control, heading or button is wider than its box. `allowed`
 * names the cuts that the page makes by design.
 */
async function expectWhole(
  page: Page,
  view: string,
  allowed: readonly string[] = [],
): Promise<void> {
  const ukrainian = new UkrainianPage(page);
  const problems = (await ukrainian.cutOff()).filter((problem) => !allowed.includes(problem));
  expect(problems, view).toEqual([]);
}

test.describe("the user interface in Ukrainian", () => {
  test.describe("a browser that prefers Ukrainian", () => {
    test.use({ locale: "uk-UA" });

    test("a uk-UA browser gets Ukrainian on its first visit", async ({ page }) => {
      const landing = new LandingPage(page);
      await landing.open();
      await expect(landing.headline()).toHaveText(HEADLINE);
      await expect(page.locator("html")).toHaveAttribute("lang", "uk");
    });

    test("a stored English choice wins over the browser", async ({ page }) => {
      await new LandingPage(page).useLook("light", "en");
      const landing = new LandingPage(page);
      await landing.open();
      await expect(landing.headline()).toHaveText("Acute care training on any screen");
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
    });
  });

  test("the language select offers English, Čeština and Українська and applies at once, stored, with lang uk", async ({
    page,
  }) => {
    const landing = new LandingPage(page);
    await landing.open();
    await expect(landing.headline()).toHaveText("Acute care training on any screen");
    await page.evaluate(() => {
      Reflect.set(window, "ukrainianUiMarker", true);
    });
    const language = page.getByRole("combobox", { name: "Language" });
    await expect(language.locator("option")).toHaveText(["English", "Čeština", "Українська"]);
    await language.selectOption("uk");
    await expect(landing.headline()).toHaveText(HEADLINE);
    await expect(page.locator("html")).toHaveAttribute("lang", "uk");
    expect(await page.evaluate(() => localStorage.getItem("openresus.locale"))).toBe("uk");
    expect(await page.evaluate((): unknown => Reflect.get(window, "ukrainianUiMarker"))).toBe(true);
    await page.reload();
    await expect(landing.headline()).toHaveText(HEADLINE);
  });

  for (const size of [COMPACT, PHONE]) {
    const label = `${String(size.width)} x ${String(size.height)}`;

    test(`the landing page is not cut off at ${label}`, async ({ page }) => {
      await page.setViewportSize(size);
      await new UkrainianPage(page).useUkrainian();
      const landing = new LandingPage(page);
      await landing.open();
      await landing.scrollToSteps();
      await expectWhole(page, "landing");
    });

    test(`SX-77 the session setup, the control panel views, the settings and the Debriefing are not cut off at ${label}`, async ({
      page,
      session,
    }) => {
      test.setTimeout(180_000);
      await page.setViewportSize(size);
      await new UkrainianPage(page).useUkrainian();
      const panel = new ControlPanelPage(page);

      await panel.openSetup(session.sessionId, session.instructorToken);
      const preparation = new PreparationPage(page);
      await expect(preparation.heading()).toBeVisible();
      await expectWhole(page, "setup");
      await preparation.openScenario();
      await expectWhole(page, "scenario list");
      await preparation.firstScenarioRow().click();
      await expect(preparation.chosenSection()).toBeVisible();
      await expectWhole(page, "chosen scenario");
      await page.goto(`/control/${session.sessionId}/setup?view=more`);
      await expect(preparation.controlLink()).toBeVisible();
      await expectWhole(page, "more", [CONTROL_LINK_CUT]);
      await preparation.openAdvanced();
      await expect(preparation.profileChoice()).toBeVisible();
      await expectWhole(page, "more with the profiles", [CONTROL_LINK_CUT]);

      await session.instructor.command(
        InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
      );
      await session.instructor.command({ type: "startRun" });
      await panel.open(session.sessionId, session.instructorToken);
      // The run screen, the two panels and the debriefing in the frame hold what the views held.
      await expect(panel.content()).toBeVisible();
      await expectWhole(page, "run screen");
      const monitors = new DeviceTabPage(page);
      await monitors.openPanel();
      await expectWhole(page, "panel Monitor");
      await page.keyboard.press("Escape");
      const tasks = new ScenarioViewPage(page);
      await tasks.openPanel();
      await expectWhole(page, "panel Úkoly");
      await page.keyboard.press("Escape");
      await new DebriefingPage(page).openFrame();
      await expectWhole(page, "debriefing");
      await panel.backToRun().click();

      const sheet = new EventSheetPage(page);
      await sheet.open();
      await expectWhole(page, "event sheet");
      await sheet.closeButton().click();

      const devicePage = await page.context().newPage();
      await pinDeviceClient(devicePage);
      await new MonitorL15Page(devicePage).open(session.sessionCode);
      const devices = new DeviceTabPage(page);
      await devices.openPanel();
      await expect(devices.controlledRow()).toContainText(/Підключено/u);
      await expectWhole(page, "devices with a monitor");
      const settings = new DeviceSettingsPage(page);
      await settings.openButton().click();
      await expect(settings.profileSelect()).toBeVisible();
      await expectWhole(page, "settings");
      await devicePage.close();
    });
  }
});
