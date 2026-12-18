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
import { RunPage } from "../pages/run.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import { UkrainianPage } from "../pages/ukrainian.page.js";
import { joinC3, startSession } from "../support/monitor-c3-journey-steps.js";

import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const OFF_HOLD_MS = 2_000;
const LONG_OFF_MS = 30_000;
const SHUTDOWN_IMAGE_MS = 6_000;
const CYRILLIC = /[\u0400-\u04FF]{3,}/u;

/** The participants' link as the setup shows it, without its scheme: an address, not a text of the language (SX-58). */
const JOIN_ADDRESS = /^[\d.:]+\/d\/[A-Z0-9]{6}$/u;

/** Fails, naming the element, for a Latin run or a Czech letter in the visible text of the page. */
async function expectUkrainianOnly(page: Page, view: string): Promise<void> {
  const problems = await new UkrainianPage(page).notUkrainian();
  expect(
    problems.filter((problem) => !JOIN_ADDRESS.test(problem.text)),
    view,
  ).toEqual([]);
}

test.describe("a full journey in Ukrainian", () => {
  test("MX-25 landing, setup, MonitorL15 and MonitorC3, a run with a transition, the event sheet and the Debriefing show no English or Czech text", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(COMPACT);

    // MonitorL15 and MonitorC3 join a session that allows every model; their profiles are set to Ukrainian
    // in the control panel (English page names). MonitorB8 and MonitorD3 have their own Ukrainian journeys (monitor-ukrainian.spec.ts).
    const started = await startSession(page, serverControl, false);
    const session = {
      sessionId: started.created.sessionId,
      sessionCode: started.created.sessionCode,
      instructorToken: started.created.instructorToken,
      instructor: started.instructor,
    };
    // The pages in Ukrainian.
    const landingPage = await page.context().newPage();
    await landingPage.setViewportSize(COMPACT);
    await new UkrainianPage(landingPage).useUkrainian();
    const landing = new LandingPage(landingPage);
    await landing.open();
    await landing.scrollToSteps();
    await expectUkrainianOnly(landingPage, "landing");
    await landingPage.close();

    const setupPage = await page.context().newPage();
    await setupPage.setViewportSize(COMPACT);
    await new UkrainianPage(setupPage).useUkrainian();
    await new ControlPanelPage(setupPage).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(setupPage);
    await expect(preparation.heading()).toBeVisible();
    await expectUkrainianOnly(setupPage, "setup");
    await setupPage.close();
    // The language of the visitor was stored by the two pages: the control panel starts in English for the settings.
    await page.goto("/");
    await page.evaluate((): void => {
      localStorage.removeItem("openresus.locale");
    });

    const l15Page = await page.context().newPage();
    await pinDeviceClient(l15Page);
    const l15 = new MonitorL15Page(l15Page);
    await l15.open(session.sessionCode);
    await l15.boot();
    await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
    const { device: c3 } = await joinC3(page, started);
    await c3.boot();
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.controlledRow()).toContainText("Connected");
    await new DeviceSettingsPage(page).applyUkrainian(
      "General",
      "general.language",
      "Українська L15",
    );
    await l15.hold("ON", OFF_HOLD_MS);
    await l15.advance(LONG_OFF_MS);
    await l15.boot();
    await expect(l15.screen()).toContainText(CYRILLIC);

    // The end-to-end server gives every new custom profile the same id: the first one goes before the second is made.
    await new DeviceSettingsPage(page).deleteCustomProfiles(
      session.sessionId,
      session.instructorToken,
    );
    // MonitorC3, the second of the two: control switches to it, its profile is set to Ukrainian the same way.
    await devices.openPanel();
    await devices
      .row(/^MonitorC3/u)
      .getByRole("button", { name: /^(Control|Ovládat)/u })
      .click();
    await expect(devices.controlledRow()).toContainText("MonitorC3");
    await new DeviceSettingsPage(page).applyUkrainian("System", "system.language", "Українська C3");
    await c3.press("On/Off");
    await c3.press("Softkey 4");
    await c3.advance(SHUTDOWN_IMAGE_MS + 100);
    await c3.boot();
    await c3.pressDialNamed("Поворотний регулятор");
    await expect(c3.mainMenu()).toContainText(CYRILLIC);

    await panel.chooseLanguage("uk");
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-second-cycle" }),
    );
    // The run screen and its two panels hold what the views held.
    await expect(panel.content()).toBeVisible();
    // The catalogue of the language arrives after the dialog closed: wait until the run screen speaks it.
    await expect(panel.more()).toHaveAccessibleName("Ще");
    await expect(new RunPage(page).tasksButton()).toBeVisible();
    await expect(new RunPage(page).tasksButton()).toContainText("Завдання");
    await expectUkrainianOnly(page, "run screen");
    await devices.openPanel();
    await expectUkrainianOnly(page, "panel Monitor");
    await page.keyboard.press("Escape");
    const tasks = new ScenarioViewPage(page);
    await tasks.openPanel();
    await expectUkrainianOnly(page, "panel Úkoly");
    await page.keyboard.press("Escape");
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await expectUkrainianOnly(page, "event sheet");
    await sheet.closeButton().click();
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expectUkrainianOnly(page, "Debriefing chronology");
  });
});
